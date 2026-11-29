import Task from './mongoDB/Task';
import { v4 as uuidv4 } from 'uuid';

// Unknown id → status 404 (routes answer with error.status || 500). A malformed id
// (Mongoose CastError) is just as unknown, so it maps to the same 404.
const notFound = (message = 'Task not found') => Object.assign(new Error(message), { status: 404 });
const withNotFound = (error: any) =>
  error?.name === 'CastError' && error?.path === '_id' ? notFound() : error;

const getTasks = async (userId: string) => {
  try {
    const tasks = await Task.find({ userId });
    return tasks;
  } catch (error: any) {
    error.status = 404;
    throw error;
  }
};

const getTask = async (taskId: string, userId: string) => {
  try {
    const task = await Task.findOne({ _id: taskId, userId });
    if (!task) throw notFound('Could not find this task in the database');
    return task;
  } catch (error: any) {
    throw withNotFound(error);
  }
};

const createTask = async (taskData: any) => {
  try {
    const task = new Task(taskData);
    await task.save();
    return task;
  } catch (error: any) {
    error.status = 400;
    throw error;
  }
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

const editTask = async (taskId: string, updatedData: any, userId: string) => {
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
