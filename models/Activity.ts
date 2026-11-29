// models/Activity.ts

import mongoose, { Schema, Model } from 'mongoose';

/*
 Activity History

 Example:
 Ahmed changed status
 TODO -> DONE
*/

export type ActivityCategory =
  | 'task'
  | 'project'
  | 'workspace'
  | 'member'
  | 'comment'
  | 'integration';

export interface IActivity {
  task?: mongoose.Types.ObjectId;
  project?: mongoose.Types.ObjectId;
  workspace?: mongoose.Types.ObjectId;
  user?: mongoose.Types.ObjectId;
  category?: ActivityCategory;
  action: string;
  message: string;
  // Denormalized display name of the affected resource (task title,
  // project name, workspace name) — avoids populate chains per row.
  resourceName?: string;
  // Added by { timestamps: true } — optional on write.
  createdAt?: Date;
  updatedAt?: Date;
}

const ActivitySchema = new Schema<IActivity>(
  {
    task: {
      type: Schema.Types.ObjectId,
      ref: 'Task',
    },
    project: {
      type: Schema.Types.ObjectId,
      ref: 'Project',
    },
    workspace: {
      type: Schema.Types.ObjectId,
      ref: 'Workspace',
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    category: {
      type: String,
      enum: ['task', 'project', 'workspace', 'member', 'comment', 'integration'],
    },
    action: String,
    message: String,
    resourceName: String,
  },
  { timestamps: true }
);

// Activity feeds are per task, newest first.
ActivitySchema.index({ task: 1, createdAt: -1 });
// Workspace-scoped feed (dashboard / workspace activity views).
ActivitySchema.index({ workspace: 1, createdAt: -1 });

const Activity: Model<IActivity> =
  mongoose.models.Activity || mongoose.model<IActivity>('Activity', ActivitySchema);
export default Activity;
