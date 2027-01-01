import type { ExamplePage } from "../example-pages";

export const projectTrackerExample: ExamplePage = {
  id: "project-tracker",
  title: "Task Management Database Schema",
  description:
    "A project tracker's database in 10 tables: members, roles, tasks, subtasks, milestones, labels and hours. With its ER diagram and SQL to copy.",
  heading: "Project and task tracker database schema",
  intro:
    "The database of a tool in which a team plans its work on a board. It holds projects with their members, tasks with subtasks and labels, and the hours that went into them.",
  summary: "Tasks with subtasks, labels and hours, in projects with their own members.",
  tableLines: {
    comments: "What members write under a task",
    projects: "What the team works on, each with a short key",
  },
  decisions: [
    {
      title: "Only a member of the project gets its tasks",
      reason:
        "The foreign key of the assignee points to project_members and not to members, and takes the project along. A task cannot be given to somebody who is not in its project.",
      sql: [
        "ALTER TABLE tasks ADD CONSTRAINT tasks_assignee_fkey FOREIGN KEY (assignee_id, project_id) REFERENCES project_members (member_id, project_id);",
      ],
    },
    {
      title: "Task numbers start at 1 in each project",
      reason:
        "People say WEB-12, not 48213. The project's key and the number make that name, and the pair of project and number is unique, so no name is given twice.",
      sql: [
        "key varchar(10) NOT NULL UNIQUE",
        "CREATE UNIQUE INDEX tasks_project_id_number_key ON tasks (project_id, number);",
      ],
    },
    {
      title: "A task that is done has a date",
      reason:
        "A check refuses the status done without completed_at. A report on what was finished in a month never misses a task.",
      sql: ["CONSTRAINT tasks_done_has_date CHECK (status <> 'done' OR completed_at IS NOT NULL)"],
    },
  ],
  sqlNotes: [
    "The MySQL text needs two changes before it runs: leave out the check tasks_not_its_own_parent, since MySQL allows none on an id that counts up by itself, and give project_members a unique key on member_id and project_id for tasks_assignee_fkey to point to.",
  ],
  relatedSearchPage: "postgresql-er-diagram",
};
