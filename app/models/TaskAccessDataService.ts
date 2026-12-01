import Task, { type ITask } from './mongoDB/Task';
import { httpError } from '@/lib/httpError';

// Unknown id → httpError 404 (the route answers with its status). A malformed id
// (Mongoose CastError) is just as unknown, so it maps to the same 404.
const notFound = (message = 'Task not found') => httpError(message, 404);
const withNotFound = (error: unknown) =>
  error instanceof Error && error.name === 'CastError' && 'path' in error && error.path === '_id' ? notFound() : error;

type TaskFields = Pick<ITask, 'task' | 'description' | 'status' | 'priority' | 'dueDate' | 'estimateMinutes' | 'spentMinutes'>;
/** A new task: the route has checked `task`; fields left out get the schema defaults */
type NewTask = Pick<ITask, 'task' | 'userId'> & Partial<TaskFields>;
/** A PATCH body: fields left out keep their value. Dates arrive as 'YYYY-MM-DD' (Mongoose casts them), null clears. */
type TaskUpdate = Partial<TaskFields>;

const getTasks = async (userId: string) => {
  const tasks = await Task.find({ userId });
  return tasks;
};

const getTask = async (taskId: string, userId: string) => {
  try {
    const task = await Task.findOne({ _id: taskId, userId });
    if (!task) throw notFound('Could not find this task in the database');
    return task;
  } catch (error) {
    throw withNotFound(error);
  }
};

const createTask = async (taskData: NewTask) => {
  const task = new Task(taskData);
  await task.save();
  return task;
};

const deleteTask = async (id: string, userId: string) => {
  try {
    const deletedTask = await Task.findOneAndDelete({ _id: id, userId });
    if (!deletedTask) throw notFound();
    return deletedTask;
  } catch (error) {
    throw withNotFound(error);
  }
};

const editTask = async (taskId: string, updatedData: TaskUpdate, userId: string) => {
  try {
    const editedTask = await Task.findOne({ _id: taskId, userId });
    if (!editedTask) throw notFound();

    editedTask.task = updatedData.task || editedTask.task;
    editedTask.status = updatedData.status || editedTask.status;
    editedTask.description = updatedData.description !== undefined ? updatedData.description : editedTask.description;

    if (updatedData.priority !== undefined) {
      editedTask.priority = updatedData.priority;
    }
    if (updatedData.dueDate !== undefined) {
      editedTask.dueDate = updatedData.dueDate;
    }
    if (updatedData.estimateMinutes !== undefined) {
      editedTask.estimateMinutes = updatedData.estimateMinutes;
    }
    if (updatedData.spentMinutes !== undefined) {
      editedTask.spentMinutes = updatedData.spentMinutes;
    }

    await editedTask.save();
    return editedTask.toObject();
  } catch (error) {
    throw withNotFound(error);
  }
};

export { getTasks, getTask, createTask, deleteTask, editTask };
