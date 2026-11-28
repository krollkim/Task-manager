import { useState, useEffect } from 'react';
import { Task } from '@/types/types';
import { ModalMode } from '@/types/types';

// Throw with the API's own error text ({ error }) when there is one
const throwApiError = async (response: Response, fallback: string): Promise<never> => {
    let message = fallback;
    try {
        const data = await response.json();
        message = data?.error || data?.message || fallback;
    } catch {
        // non-JSON body — keep the fallback
    }
    throw new Error(message);
};

const getTasks = async () => {
    const response = await fetch('/api/tasks');
    if (!response.ok) await throwApiError(response, 'Failed to fetch tasks');
    return response.json();
};

const addTask = async (newTask: any) => {
    const response = await fetch('/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newTask) });
    if (!response.ok) await throwApiError(response, 'Failed to add task');
    return response.json();
};

const deleteTask = async (id: string) => {
    const response = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    if (!response.ok) await throwApiError(response, 'Failed to delete task');
    return response.json();
};

const editTask = async (id: string, updates: any) => {
    const response = await fetch(`/api/tasks/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updates) });
    if (!response.ok) await throwApiError(response, 'Failed to edit task');
    return response.json();
};

const updateTaskStatus = async (id: string, status: string) => {
    const response = await fetch(`/api/tasks/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
    if (!response.ok) await throwApiError(response, 'Failed to update task status');
    return response.json();
};


export const useTasks = () => {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [taskToEdit, setTaskToEdit] = useState<Task | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [modalMode, setModalMode] = useState<ModalMode>("edit");
    const [loadError, setLoadError] = useState<string | null>(null);

    // Load tasks on mount
    useEffect(() => {
        const loadTasks = async () => {
            try {
                const fetchedTasks = await getTasks();
                console.log('📋 Fetched tasks:', fetchedTasks);
                console.log('📋 Tasks count:', fetchedTasks?.length || 0);
                setTasks(fetchedTasks);
                setLoadError(null);
            } catch (error) {
                console.error('❌ Error loading tasks:', error.message);
                setLoadError(error.message);
            }
        };
        loadTasks();
    }, []);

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

    const openModal = (task: Task, mode: ModalMode) => {
        console.log('Mode:', mode);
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
