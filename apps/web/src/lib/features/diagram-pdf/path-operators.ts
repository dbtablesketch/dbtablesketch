// Outlines as PDF path operators (ISO 32000-1, 8.5.2): SVG paths, rounded rectangles and circles.
// PDF has only lines and cubic curves, so arcs and quadratic curves are turned into those.
import { pdfNumber } from "../docs/pdf/pdf-file.ts";

type Point = { x: number; y: number };

/** How far a curve's handles reach along a quarter of a circle of radius 1. */
const quarterCircleHandle = 0.5522847498;

const operator = (name: string, ...points: Point[]) =>
  `${points.map(({ x, y }) => `${pdfNumber(x)} ${pdfNumber(y)} `).join("")}${name}\n`;

/**
 * An SVG arc as curves of at most a quarter turn each (SVG 2, B.2.4, from the end points to the
 * center).
 */
function arcOperators(
  start: Point,
  radii: Point,
  turnDegrees: number,
  isLargeArc: boolean,
  isClockwise: boolean,
  end: Point,
): string {
  if (start.x === end.x && start.y === end.y) {
    return "";
  }
  if (radii.x === 0 || radii.y === 0) {
    return operator("l", end);
  }
  const turn = (turnDegrees * Math.PI) / 180;
  const cosine = Math.cos(turn);
  const sine = Math.sin(turn);
  const halfX = (start.x - end.x) / 2;
  const halfY = (start.y - end.y) / 2;
  const startX = cosine * halfX + sine * halfY;
  const startY = -sine * halfX + cosine * halfY;
  // Radii too short to reach from one point to the other grow until they do.
  const reach = (startX / radii.x) ** 2 + (startY / radii.y) ** 2;
  const growth = Math.max(1, Math.sqrt(reach));
  const radiusX = Math.abs(radii.x) * growth;
  const radiusY = Math.abs(radii.y) * growth;
  const distance = (startX / radiusX) ** 2 + (startY / radiusY) ** 2;
  const side = isLargeArc === isClockwise ? -1 : 1;
  const share = side * Math.sqrt(Math.max(0, 1 / distance - 1));
  const middleX = (share * radiusX * startY) / radiusY;
  const middleY = (-share * radiusY * startX) / radiusX;
  const centerX = cosine * middleX - sine * middleY + (start.x + end.x) / 2;
  const centerY = sine * middleX + cosine * middleY + (start.y + end.y) / 2;
  const startAngle = Math.atan2((startY - middleY) / radiusY, (startX - middleX) / radiusX);
  const endAngle = Math.atan2((-startY - middleY) / radiusY, (-startX - middleX) / radiusX);
  let sweep = endAngle - startAngle;
  if (isClockwise && sweep < 0) {
    sweep += 2 * Math.PI;
  } else if (!isClockwise && sweep > 0) {
    sweep -= 2 * Math.PI;
  }

  /** A point of the circle of radius 1 around 0, 0, as it lies on the ellipse. */
  const onEllipse = (x: number, y: number): Point => ({
    x: centerX + cosine * radiusX * x - sine * radiusY * y,
    y: centerY + sine * radiusX * x + cosine * radiusY * y,
  });
  const curveCount = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-6));
  const step = sweep / curveCount;
  const handle = (4 / 3) * Math.tan(step / 4);
  let operators = "";
  for (let curve = 0; curve < curveCount; curve += 1) {
    const from = startAngle + curve * step;
    const to = from + step;
    operators += operator(
      "c",
      onEllipse(Math.cos(from) - handle * Math.sin(from), Math.sin(from) + handle * Math.cos(from)),
      onEllipse(Math.cos(to) + handle * Math.sin(to), Math.sin(to) - handle * Math.cos(to)),
      curve === curveCount - 1 ? end : onEllipse(Math.cos(to), Math.sin(to)),
    );
  }
  return operators;
}

/** Reads an SVG path's commands, numbers and flags, which may stand without spaces between them. */
class PathReader {
  #path: string;
  #position = 0;

  constructor(path: string) {
    this.#path = path;
  }

  #read(pattern: RegExp): string | null {
    pattern.lastIndex = this.#position;
    const match = pattern.exec(this.#path);
    if (match === null) {
      return null;
    }
    this.#position = pattern.lastIndex;
    return match[1] ?? "";
  }

  get isAtEnd(): boolean {
    return /^[\s,]*$/.test(this.#path.slice(this.#position));
  }

  command(): string | null {
    return this.#read(/[\s,]*([A-Za-z])/y);
  }

  number(): number {
    const text = this.#read(/[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y);
    if (text === null) {
      throw new Error(`The path ${this.#path} lacks a number at ${this.#position}`);
    }
    return Number(text);
  }

  /** An arc's flag is one digit, and the next number may follow it at once. */
  flag(): boolean {
    const text = this.#read(/[\s,]*([01])/y);
    if (text === null) {
      throw new Error(`The path ${this.#path} lacks a flag at ${this.#position}`);
    }
    return text === "1";
  }
}

/** An SVG path as operators; throws on a command the image export does not write. */
export function pathOperators(path: string): string {
  const reader = new PathReader(path);
  let operators = "";
  let command = "";
  let current: Point = { x: 0, y: 0 };
  let subpathStart = current;
  while (!reader.isAtEnd) {
    const nextCommand = reader.command();
    if (nextCommand !== null) {
      command = nextCommand;
    } else if (command === "M" || command === "m") {
      // More points after a move are lines.
      command = command === "M" ? "L" : "l";
    } else if (command === "" || command.toUpperCase() === "Z") {
      throw new Error(`The path ${path} has a number where a command belongs`);
    }
    const isRelative = command === command.toLowerCase();
    const origin = isRelative ? current : { x: 0, y: 0 };
    const point = (): Point => {
      const x = origin.x + reader.number();
      return { x, y: origin.y + reader.number() };
    };
    switch (command.toUpperCase()) {
      case "M":
        current = point();
        subpathStart = current;
        operators += operator("m", current);
        break;
      case "L":
        current = point();
        operators += operator("l", current);
        break;
      case "H":
        current = { x: origin.x + reader.number(), y: current.y };
        operators += operator("l", current);
        break;
      case "V":
        current = { x: current.x, y: origin.y + reader.number() };
        operators += operator("l", current);
        break;
      case "C": {
        const firstHandle = point();
        const secondHandle = point();
        current = point();
        operators += operator("c", firstHandle, secondHandle, current);
        break;
      }
      case "Q": {
        const handle = point();
        const end = point();
        const towardsHandle = (from: Point): Point => ({
          x: from.x + ((handle.x - from.x) * 2) / 3,
          y: from.y + ((handle.y - from.y) * 2) / 3,
        });
        operators += operator("c", towardsHandle(current), towardsHandle(end), end);
        current = end;
        break;
      }
      case "A": {
        const radii = { x: reader.number(), y: reader.number() };
        const turnDegrees = reader.number();
        const isLargeArc = reader.flag();
        const isClockwise = reader.flag();
        const end = point();
        operators += arcOperators(current, radii, turnDegrees, isLargeArc, isClockwise, end);
        current = end;
        break;
      }
      case "Z":
        current = subpathStart;
        operators += "h\n";
        break;
      default:
        throw new Error(`The PDF cannot draw the path command ${command}`);
    }
  }
  return operators;
}

export type Rectangle = { x: number; y: number; width: number; height: number };

/** A rectangle, with corners of a radius when one is given. */
export function rectangleOperators(
  { x, y, width, height }: Rectangle,
  radiusX = 0,
  radiusY = radiusX,
): string {
  const cornerX = Math.min(radiusX, width / 2);
  const cornerY = Math.min(radiusY, height / 2);
  if (cornerX <= 0 || cornerY <= 0) {
    return `${[x, y, width, height].map(pdfNumber).join(" ")} re\n`;
  }
  const right = x + width;
  const bottom = y + height;
  // From a corner's edge to its handle.
  const handleX = cornerX * (1 - quarterCircleHandle);
  const handleY = cornerY * (1 - quarterCircleHandle);
  return [
    operator("m", { x: x + cornerX, y }),
    operator("l", { x: right - cornerX, y }),
    operator(
      "c",
      { x: right - handleX, y },
      { x: right, y: y + handleY },
      { x: right, y: y + cornerY },
    ),
    operator("l", { x: right, y: bottom - cornerY }),
    operator(
      "c",
      { x: right, y: bottom - handleY },
      { x: right - handleX, y: bottom },
      { x: right - cornerX, y: bottom },
    ),
    operator("l", { x: x + cornerX, y: bottom }),
    operator(
      "c",
      { x: x + handleX, y: bottom },
      { x, y: bottom - handleY },
      { x, y: bottom - cornerY },
    ),
    operator("l", { x, y: y + cornerY }),
    operator("c", { x, y: y + handleY }, { x: x + handleX, y }, { x: x + cornerX, y }),
    "h\n",
  ].join("");
}

export function circleOperators(centerX: number, centerY: number, radius: number): string {
  const diameter = radius * 2;
  return rectangleOperators(
    { x: centerX - radius, y: centerY - radius, width: diameter, height: diameter },
    radius,
  );
}
