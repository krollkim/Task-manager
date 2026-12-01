import { useState, useEffect, useCallback } from 'react';
import { Task } from '@/types/types';
import { ModalMode } from '@/types/types';
import { apiFetch } from '@/services/http';

// apiFetch throws ApiError with the API's own error text ({ error }) and signals 401s
const getTasks = async (): Promise<Task[]> => apiFetch('/api/tasks', {}, 'Failed to fetch tasks');

const addTask = async (newTask: Omit<Task, '_id' | 'createdAt'>): Promise<Task> =>
    apiFetch('/api/tasks', { method: 'POST', body: newTask }, 'Failed to add task');

const deleteTask = async (id: string) =>
    apiFetch(`/api/tasks/${id}`, { method: 'DELETE' }, 'Failed to delete task');

const editTask = async (id: string, updates: Partial<Task>): Promise<Task> =>
    apiFetch(`/api/tasks/${id}`, { method: 'PATCH', body: updates }, 'Failed to edit task');

const updateTaskStatus = async (id: string, status: string): Promise<Task> =>
    apiFetch(`/api/tasks/${id}`, { method: 'PATCH', body: { status } }, 'Failed to update task status');


export const useTasks = () => {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [taskToEdit, setTaskToEdit] = useState<Task | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [modalMode, setModalMode] = useState<ModalMode>("edit");
    const [loadError, setLoadError] = useState<string | null>(null);

    // Applies a load to state (mount, and Retry after a failed load). State only changes in the
    // callbacks, after the answer.
    const applyLoad = useCallback(
        (request: Promise<Task[]>) =>
            request.then(
                (fetchedTasks) => {
                    setTasks(Array.isArray(fetchedTasks) ? fetchedTasks : []);
                    setLoadError(null);
                },
                (error) => {
                    console.error('❌ Error loading tasks:', error.message);
                    setLoadError(error.message);
                }
            ),
        []
    );
    const reloadTasks = useCallback(() => applyLoad(getTasks()), [applyLoad]);

    useEffect(() => {
        applyLoad(getTasks());
    }, [applyLoad]);

    // add / delete / edit update local state only after the server succeeds,
    // and rethrow on failure so the caller can show the error.
    const handleAddTask = async (newTask: Omit<Task, '_id' | 'createdAt'>) => {
        const addedTask = await addTask(newTask);
        setTasks((prev) => [...prev, addedTask]);
    };

    const handleDelete = async (_id: string) => {
        await deleteTask(_id);
        setTasks((prev) => prev.filter((task) => task._id !== _id));
    };

    const handleEdit = async (_id: string, updatedTask: Partial<Task>) => {
        const editedTask = await editTask(_id, updatedTask);
        setTasks((prev) =>
            prev.map((task) => (task._id === _id ? { ...task, ...editedTask } : task))
        );
    };

    const handleComplete = async (id: string) => {
        try {
            const updatedTask = await updateTaskStatus(id, 'done');
            setTasks((prev) =>
                prev.map((task) => (task._id === id ? { ...task, status: updatedTask.status } : task))
            );
        } catch (error) {
            console.error(error.message);
        }
    };

    // task = null → the sheet opens for a new task
    const openModal = (task: Task | null, mode: ModalMode) => {
        setTaskToEdit(task);
        setModalMode(mode);
        setIsOpen(true);
    };

    const closeModal = () => {
        setTaskToEdit(null);
        setIsOpen(false);
    };

    return {
        tasks,
        loadError,
        reloadTasks,
        taskToEdit,
        isOpen,
        modalMode,
        openModal,
        closeModal,
        handleAddTask,
        handleDelete,
        handleEdit,
        handleComplete,
    };
};
