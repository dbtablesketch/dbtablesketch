import type { ExamplePage } from "../example-pages";

export const schoolExample: ExamplePage = {
  id: "school",
  title: "School Management Database Schema",
  description:
    "A school's database in 10 tables: teachers, courses, classes, terms, students, enrolments and grades. For MySQL, with its ER diagram and SQL.",
  heading: "School database schema",
  intro:
    "The database of a school that teaches its courses anew each term. It says who teaches what and where, which students are in which class, and how they did.",
  summary: "Teachers, classes and terms, and the students with their grades.",
  tableLines: {
    departments: "Each has its teachers and its courses",
    teachers: "Who teaches, and in which department",
    terms: "Parts of the school year, each with its first and last day",
    students: "Who goes to the school, each with a number",
  },
  decisions: [
    {
      title: "A course is not a class",
      reason:
        "Biology 1 is a course, and it stays the same for years. A class is that course in one term, with a teacher, a room and a time, so last year's classes stay as they were.",
      sql: [
        "ALTER TABLE `classes` ADD FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE RESTRICT;",
        "ALTER TABLE `classes` ADD FOREIGN KEY (`term_id`) REFERENCES `terms` (`id`) ON DELETE RESTRICT;",
      ],
    },
    {
      title: "A student is in a class once",
      reason:
        "The primary key of enrolments is the student and the class together. Somebody who leaves the class keeps the row, with the status withdrawn.",
      sql: [
        "`status` enum('active', 'completed', 'withdrawn') NOT NULL DEFAULT 'active'",
        "PRIMARY KEY (`student_id`, `class_id`)",
      ],
    },
    {
      title: "Grades go with the student, not with the test",
      reason:
        "Deleting a student takes their grades along. A test that has grades cannot be deleted, so nobody loses a mark because somebody tidied up.",
      sql: [
        "ALTER TABLE `grades` ADD FOREIGN KEY (`student_id`) REFERENCES `students` (`id`) ON DELETE CASCADE;",
        "ALTER TABLE `grades` ADD FOREIGN KEY (`assessment_id`) REFERENCES `assessments` (`id`) ON DELETE RESTRICT;",
      ],
    },
  ],
  sqlNotes: [],
  relatedSearchPage: "mysql-er-diagram",
};
