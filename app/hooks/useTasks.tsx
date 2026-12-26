import { useState, useEffect, useCallback, useRef } from 'react';
import { Task } from '@/types/types';
import { ModalMode } from '@/types/types';
import { ApiError, apiFetch, uiMessages } from '@/services/http';
import { useAuth } from '@/hooks/useAuth';
import { usePulse } from '@/components/live/PulseProvider';
import { MY_TASKS, isInScope, taskListUrl, type TaskScope } from '@/components/dashboard/taskScope';

// apiFetch throws ApiError with the API's own error text ({ error }) and signals 401s.
// A team action the user may not do → 403 with the server's message; a task that's gone → 404.

/** Fallback sentences (the server's own text wins), in the UI language at the time of the request */
const errorWords = () => uiMessages().tasks.errors;

/** The list answer is an array; `{ tasks }` is accepted too, should the route ever wrap it */
const getTasks = async (url: string): Promise<Task[]> => {
    const data = await apiFetch<Task[] | { tasks?: Task[] }>(url, {}, errorWords().load);
    if (Array.isArray(data)) return data;
    return Array.isArray(data?.tasks) ? data.tasks : [];
};

/** Team tasks send teamId (+ assigneeId); personal tasks send neither */
export type NewTask = Omit<Task, '_id' | 'createdAt'>;

const addTask = async (newTask: NewTask): Promise<Task> =>
    apiFetch('/api/tasks', { method: 'POST', body: newTask }, errorWords().add);

const deleteTask = async (id: string) =>
    apiFetch(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }, errorWords().delete);

const editTask = async (id: string, updates: Partial<Task>): Promise<Task> =>
    apiFetch(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: updates }, errorWords().edit);

interface Loaded {
    /** The list url this answer belongs to (a scope change shows nothing old) */
    url: string;
    tasks: Task[];
    error: string | null;
}

/**
 * The tasks of one scope (default "My tasks"), plus the task sheet's open state. Loads on mount, when the
 * scope changes, and whenever the pulse reports a change (a teammate edited a shared task). A refresh keeps
 * the list on screen; a failed refresh keeps it too — only a first load shows its error.
 */
export const useTasks = (scope: TaskScope = MY_TASKS) => {
    const { user } = useAuth();
    const myId = user?.id;
    const { version } = usePulse();
    const url = taskListUrl(scope);

    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [taskToEdit, setTaskToEdit] = useState<Task | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [modalMode, setModalMode] = useState<ModalMode>("edit");

    // Only the newest load may land: an older answer (previous scope, slow request) is dropped
    const requestRef = useRef(0);

    // State only changes in the callbacks, after the answer (mount, scope change, pulse, Retry)
    const applyLoad = useCallback((forUrl: string, request: Promise<Task[]>) => {
        const id = ++requestRef.current;
        return request.then(
            (tasks) => {
                if (id !== requestRef.current) return;
                setLoaded({ url: forUrl, tasks, error: null });
            },
            (error: unknown) => {
                if (id !== requestRef.current) return;
                const message = error instanceof Error ? error.message : errorWords().load;
                // A 404 (a project / team that's gone) is an expected answer the page shows itself
                if (!(error instanceof ApiError && error.status === 404)) console.error('❌ Error loading tasks:', message);
                // A failed refresh keeps the list that's on screen
                setLoaded((prev) => (prev?.url === forUrl && prev.error === null ? prev : { url: forUrl, tasks: [], error: message }));
            }
        );
    }, []);

    useEffect(() => {
        applyLoad(url, getTasks(url));
    }, [url, version, applyLoad]);

    const reloadTasks = useCallback(() => applyLoad(url, getTasks(url)), [applyLoad, url]);

    const current = loaded?.url === url ? loaded : null;
    const tasks = current?.tasks ?? [];

    /** Local change to the list on screen — dropped when the scope changed meanwhile */
    const updateList = useCallback((forUrl: string, update: (list: Task[]) => Task[]) => {
        setLoaded((prev) => (prev && prev.url === forUrl ? { ...prev, tasks: update(prev.tasks) } : prev));
    }, []);

    // add / delete / edit update local state only after the server succeeds,
    // and rethrow on failure so the caller can show the error.
    const handleAddTask = async (newTask: NewTask) => {
        const forUrl = url;
        const addedTask = await addTask(newTask);
        updateList(forUrl, (list) =>
            isInScope(addedTask, scope, myId) ? [...list.filter((t) => t._id !== addedTask._id), addedTask] : list
        );
        return addedTask;
    };

    const handleDelete = async (_id: string) => {
        const forUrl = url;
        await deleteTask(_id);
        updateList(forUrl, (list) => list.filter((task) => task._id !== _id));
    };

    /** Removes a task the server says is gone (404) without asking it again */
    const forgetTask = (_id: string) => updateList(url, (list) => list.filter((task) => task._id !== _id));

    const handleEdit = async (_id: string, updatedTask: Partial<Task>) => {
        const forUrl = url;
        const editedTask = await editTask(_id, updatedTask);
        // A task that no longer fits the scope (reassigned away from "My tasks") leaves the board now
        updateList(forUrl, (list) =>
            list
                .map((task) => (task._id === _id ? { ...task, ...editedTask } : task))
                .filter((task) => task._id !== _id || isInScope(task, scope, myId))
        );
        return editedTask;
    };

    // Stage 4: a task in a project opens its ticket drawer (TaskBoard mounts StandaloneTicketDrawer with this
    // id), not the task sheet — from the board, the calendar agenda and the palette alike
    const [ticketTaskId, setTicketTaskId] = useState<string | null>(null);

    // task = null → the sheet opens for a new task
    const openModal = useCallback((task: Task | null, mode: ModalMode) => {
        if (task?.projectId) {
            setTicketTaskId(task._id);
            return;
        }
        setTaskToEdit(task);
        setModalMode(mode);
        setIsOpen(true);
    }, []);

    const closeModal = useCallback(() => {
        setTaskToEdit(null);
        setIsOpen(false);
    }, []);

    const closeTicket = useCallback(() => setTicketTaskId(null), []);

    /** A change saved elsewhere (the ticket drawer): show it now — leaves the board if it no longer fits */
    const applyTaskChange = useCallback(
        (changed: Task) =>
            updateList(url, (list) =>
                list
                    .map((task) => (task._id === changed._id ? { ...task, ...changed } : task))
                    .filter((task) => task._id !== changed._id || isInScope(task, scope, myId))
            ),
        [updateList, url, scope, myId]
    );

    return {
        scope,
        tasks,
        /** Nothing to show yet for this scope (first load, or a new scope) */
        loading: !current,
        loadError: current?.error ?? null,
        reloadTasks,
        taskToEdit,
        isOpen,
        modalMode,
        openModal,
        closeModal,
        handleAddTask,
        handleDelete,
        handleEdit,
        forgetTask,
        /** The project task whose ticket drawer is open (null = closed) */
        ticketTaskId,
        closeTicket,
        applyTaskChange,
    };
};

export type TasksBoard = ReturnType<typeof useTasks>;
