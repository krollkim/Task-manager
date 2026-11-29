'use client';

import React, { useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { Task } from '@/types/types';
import { cardEnter } from '@/lib/animations';
import { parseLocalDate, toDateKey } from '@/utils/date';

interface TaskCardProps {
  task: Task;
  onEdit?: (task: Task) => void;
  onDelete?: (id: string) => void;
  onStatusChange?: (id: string, status: Task['status']) => void;
  onQuickUpdate?: (id: string, updates: Partial<Task>) => void;
  className?: string;
}

const PRIORITIES: Task['priority'][] = ['low', 'medium', 'high', 'urgent'];

// 36px touch target, visible keyboard focus
const ACTION_BUTTON =
  'focus-ring min-w-9 min-h-9 flex items-center justify-center rounded-lg transition-colors duration-200';
const MENU_ITEM =
  'focus-ring w-full px-3 py-1.5 text-left text-sm text-white hover:bg-white/10 focus:bg-white/10 transition-colors flex items-center space-x-2';

/** Due dates are stored at UTC midnight → read the calendar day from the string, not the local time */
const dueDay = (dueDate: string) => parseLocalDate(toDateKey(dueDate));

const TaskCard: React.FC<TaskCardProps> = ({
  task,
  onEdit,
  onDelete,
  onStatusChange,
  onQuickUpdate,
  className = ''
}) => {
  const cardRef = useRef<HTMLDivElement>(null);

  const [priorityMenuOpen, setPriorityMenuOpen] = React.useState(false);
  const [priorityMenuPos, setPriorityMenuPos] = React.useState({ top: 0, left: 0 });
  const [datePickerOpen, setDatePickerOpen] = React.useState(false);
  const [datePickerPos, setDatePickerPos] = React.useState({ top: 0, left: 0 });
  const [rescheduleMenuOpen, setRescheduleMenuOpen] = React.useState(false);
  const [rescheduleMenuPos, setRescheduleMenuPos] = React.useState({ top: 0, left: 0 });

  useEffect(() => {
    if (cardRef.current) cardEnter(cardRef.current);
    return () => { gsap.killTweensOf(cardRef.current); };
  }, []);

  // The chip/button that opened a popup — keyboard focus goes back to it when the popup closes
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const restoreTriggerFocus = () => lastTriggerRef.current?.focus();

  // Close chip popups on Escape
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (priorityMenuOpen) setPriorityMenuOpen(false);
        else if (datePickerOpen) setDatePickerOpen(false);
        else if (rescheduleMenuOpen) setRescheduleMenuOpen(false);
        restoreTriggerFocus();
      }
    };
    if (priorityMenuOpen || datePickerOpen || rescheduleMenuOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [priorityMenuOpen, datePickerOpen, rescheduleMenuOpen]);

  const getStatusIcon = (status: Task['status']) => {
    switch (status) {
      case 'done':        return <span className="text-green-400 text-xl">✅</span>;
      case 'in-progress': return <span className="text-yellow-400 text-xl">⏳</span>;
      default:            return <span className="text-white/60 text-xl">⭕</span>;
    }
  };

  // Cycle: todo → in-progress → done → todo
  const handleStatusToggle = () => {
    const next: Record<Task['status'], Task['status']> = {
      'todo': 'in-progress',
      'in-progress': 'done',
      'done': 'todo',
    };
    onStatusChange?.(task._id, next[task.status]);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const getPriorityColor = (priority?: Task['priority']) => {
    switch (priority) {
      case 'urgent': return 'bg-red-500';
      case 'high':   return 'bg-orange-500';
      case 'medium': return 'bg-yellow-500';
      case 'low':    return 'bg-blue-500';
      default:       return 'bg-gray-500';
    }
  };

  const getPriorityChipStyle = (priority?: Task['priority']) => {
    switch (priority) {
      case 'urgent': return 'border-red-500/30 text-red-300 bg-red-500/10 hover:border-red-500/50';
      case 'high':   return 'border-orange-500/30 text-orange-300 bg-orange-500/10 hover:border-orange-500/50';
      case 'medium': return 'border-yellow-500/30 text-yellow-300 bg-yellow-500/10 hover:border-yellow-500/50';
      case 'low':    return 'border-blue-500/30 text-blue-300 bg-blue-500/10 hover:border-blue-500/50';
      default:       return 'border-white/10 text-white/60 hover:border-white/30';
    }
  };

  // Pass 3: priority-driven card glow — cleared when done
  const getPriorityCardStyle = () => {
    if (task.status === 'done') return '';
    switch (task.priority) {
      case 'urgent': return 'shadow-[0_0_10px_rgba(220,38,38,0.35)] border-red-500/40';
      case 'high':   return 'shadow-[0_0_10px_rgba(249,115,22,0.3)] border-orange-500/35';
      case 'medium': return 'shadow-[0_0_8px_rgba(96,165,250,0.25)] border-blue-400/30';
      default:       return '';
    }
  };

  const getPriorityLabel = (priority?: Task['priority']) => {
    return priority ? priority.charAt(0).toUpperCase() + priority.slice(1) : 'Medium';
  };

  const isOverdue = (dueDate?: string) => {
    if (!dueDate) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return dueDay(dueDate) < today;
  };

  const handlePriorityChipClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    lastTriggerRef.current = e.currentTarget as HTMLElement;
    setDatePickerOpen(false);
    const rect = e.currentTarget.getBoundingClientRect();
    setPriorityMenuPos({
      top: rect.bottom + 160 > window.innerHeight ? rect.top - 160 : rect.bottom + 4,
      left: rect.left + 140 > window.innerWidth ? rect.right - 140 : rect.left,
    });
    setPriorityMenuOpen(!priorityMenuOpen);
  };

  const handlePriorityChange = (newPriority: Task['priority']) => {
    onQuickUpdate?.(task._id, { priority: newPriority });
    setPriorityMenuOpen(false);
    restoreTriggerFocus();
  };

  const handleDateChipClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    lastTriggerRef.current = e.currentTarget as HTMLElement;
    setPriorityMenuOpen(false);
    const rect = e.currentTarget.getBoundingClientRect();
    setDatePickerPos({
      top: rect.bottom + 60 > window.innerHeight ? rect.top - 60 : rect.bottom + 4,
      left: rect.left + 220 > window.innerWidth ? rect.right - 220 : rect.left,
    });
    dateTypedRef.current = false;
    pendingDateRef.current = null;
    setDatePickerOpen(!datePickerOpen);
  };

  const handleDateChange = (newDate: string) => {
    onQuickUpdate?.(task._id, { dueDate: newDate || null }); // null clears; undefined is dropped from JSON
    setDatePickerOpen(false);
    restoreTriggerFocus();
  };

  // Keyboard-typed due date: saved on Enter (see the date picker input)
  const dateTypedRef = useRef(false);
  const pendingDateRef = useRef<string | null>(null);
  const commitTypedDate = () => {
    const value = pendingDateRef.current;
    if (value === null) { setDatePickerOpen(false); restoreTriggerFocus(); return; } // unchanged
    if (value && Number(value.slice(0, 4)) < 1970) return; // incomplete year — keep editing
    handleDateChange(value);
  };

  const formatDue = (dueDate: string) =>
    dueDay(dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const handleRescheduleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    lastTriggerRef.current = e.currentTarget as HTMLElement;
    setPriorityMenuOpen(false);
    setDatePickerOpen(false);
    const rect = e.currentTarget.getBoundingClientRect();
    setRescheduleMenuPos({
      top: rect.bottom + 80 > window.innerHeight ? rect.top - 80 : rect.bottom + 4,
      left: rect.left + 140 > window.innerWidth ? rect.right - 140 : rect.left,
    });
    setRescheduleMenuOpen(!rescheduleMenuOpen);
  };

  const handleReschedule = (daysFromNow: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    const pad = (n: number) => String(n).padStart(2, '0');
    onQuickUpdate?.(task._id, { dueDate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` });
    setRescheduleMenuOpen(false);
    restoreTriggerFocus();
  };

  return (
    <div ref={cardRef} className={`
      task-glass rounded-xl
      p-5 transition-all duration-300 ease-out
      hover:-translate-y-1 hover:shadow-[0_8px_30px_rgba(0,0,0,0.5),0_0_0_1px_rgba(255,255,255,0.12)]
      relative group cursor-pointer
      ${getPriorityCardStyle()}
      ${task.status === 'done' ? 'opacity-55 hover:opacity-70' : ''}
      ${className}
    `}>
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center space-x-3 flex-1">
          <button
            onClick={handleStatusToggle}
            type="button"
            className="focus-ring flex-shrink-0 hover:scale-125 active:scale-95 transition-all duration-300
                       hover:drop-shadow-lg rounded-full p-1"
            title={`Status: ${task.status} — click to advance`}
            aria-label={`Status: ${task.status} — click to advance`}
          >
            {getStatusIcon(task.status)}
          </button>
          <h3 className={`
            text-white font-semibold text-lg leading-tight flex-1 transition-all duration-300
            group-hover:translate-x-1
            ${task.status === 'done' ? 'line-through text-white/60' : ''}
          `}>
            {task.task}
          </h3>
        </div>

        {/* Inline actions — hover-revealed only with a mouse at desktop width;
            always visible on touch devices, small screens, and while focused by keyboard */}
        <div className="hover-reveal flex items-center space-x-1 transition-all duration-300">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); handleStatusToggle(); }}
            title="Advance status"
            aria-label="Advance status"
            className={`${ACTION_BUTTON} text-green-400/80 hover:text-green-300 hover:bg-green-500/10`}
          >
            <span className="text-sm">✓</span>
          </button>
          <button
            type="button"
            onClick={handleRescheduleClick}
            title="Reschedule"
            aria-label="Reschedule"
            aria-haspopup="menu"
            aria-expanded={rescheduleMenuOpen}
            className={`${ACTION_BUTTON} text-blue-400/80 hover:text-blue-300 hover:bg-blue-500/10`}
          >
            <span className="text-sm">📅</span>
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onEdit?.(task); }}
            title="Edit"
            aria-label="Edit task"
            className={`${ACTION_BUTTON} text-white/60 hover:text-white hover:bg-white/10`}
          >
            <span className="text-sm">✏️</span>
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDelete?.(task._id); }}
            title="Delete"
            aria-label="Delete task"
            className={`${ACTION_BUTTON} text-red-400/80 hover:text-red-300 hover:bg-red-500/10`}
          >
            <span className="text-sm">🗑️</span>
          </button>
        </div>
      </div>

      {/* Description */}
      {task.description && (
        <p className="text-white/60 text-sm mb-4 leading-relaxed">
          {task.description}
        </p>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <span className={`
            ${task.status === 'done'
              ? 'bg-green-500/20 text-green-300 border-green-500/30'
              : task.status === 'in-progress'
              ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30'
              : 'bg-blue-500/20 text-blue-300 border-blue-500/30'}
            border font-medium text-xs capitalize px-2 py-1 rounded-full transition-all duration-300
          `}>
            {(task.status || 'todo').replace('-', ' ')}
          </span>
          <button
            type="button"
            onClick={handlePriorityChipClick}
            aria-label={`Priority: ${getPriorityLabel(task.priority)} — change`}
            aria-haspopup="menu"
            aria-expanded={priorityMenuOpen}
            className={`focus-ring touch-hit flex items-center space-x-1.5 px-2 py-0.5 rounded-full border text-xs transition-colors ${getPriorityChipStyle(task.priority)}`}
          >
            <span className={`w-2 h-2 rounded-full ${getPriorityColor(task.priority)} flex-shrink-0`} />
            <span>{getPriorityLabel(task.priority)}</span>
          </button>
        </div>

        <div className="flex items-center space-x-2 text-white/60 text-xs">
          <button
            type="button"
            onClick={handleDateChipClick}
            aria-label={task.dueDate ? `Due ${formatDue(task.dueDate)} — change due date` : 'Add due date'}
            aria-haspopup="dialog"
            aria-expanded={datePickerOpen}
            className={`focus-ring touch-hit flex items-center space-x-1 px-1.5 py-0.5 rounded-full border transition-colors ${
              task.dueDate
                ? isOverdue(task.dueDate) && task.status !== 'done'
                  ? 'border-red-500/40 text-red-300 bg-red-500/10 hover:border-red-500/60'
                  : 'border-white/10 text-white/70 hover:border-white/30'
                : 'border-dashed border-white/20 text-white/60 hover:border-white/40 hover:text-white/80'
            }`}
          >
            {task.dueDate ? (
              <>
                <span className="text-xs">{isOverdue(task.dueDate) && task.status !== 'done' ? '⚠' : '📅'}</span>
                <span>Due {formatDue(task.dueDate)}</span>
              </>
            ) : (
              <>
                <span className="text-xs">📅</span>
                <span>Add due</span>
              </>
            )}
          </button>
          <span className="flex items-center space-x-1">
            <span className="text-sm">🕒</span>
            <span>{formatDate(task.createdAt instanceof Date ? task.createdAt.toISOString() : String(task.createdAt))}</span>
          </span>
        </div>
      </div>

      {/* Priority Quick-Change Portal */}
      {priorityMenuOpen && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPriorityMenuOpen(false)} />
          <div
            role="menu"
            aria-label="Priority"
            className="fixed bg-slate-800/95 backdrop-blur-sm rounded-xl border border-white/10 shadow-xl z-50 min-w-[140px] py-1"
            style={{ top: `${priorityMenuPos.top}px`, left: `${priorityMenuPos.left}px` }}
          >
            {PRIORITIES.map((p) => (
              <button
                key={p}
                type="button"
                role="menuitemradio"
                aria-checked={(task.priority || 'medium') === p}
                autoFocus={(task.priority || 'medium') === p}
                onClick={() => handlePriorityChange(p)}
                className={`${MENU_ITEM} ${
                  (task.priority || 'medium') === p ? 'bg-white/5' : ''
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${getPriorityColor(p)}`} />
                <span>{getPriorityLabel(p)}</span>
              </button>
            ))}
          </div>
        </>,
        document.body
      )}

      {/* Reschedule Portal */}
      {rescheduleMenuOpen && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setRescheduleMenuOpen(false)} />
          <div
            role="menu"
            aria-label="Reschedule"
            className="fixed bg-slate-800/95 backdrop-blur-sm rounded-xl border border-white/10 shadow-xl z-50 min-w-[140px] py-1"
            style={{ top: `${rescheduleMenuPos.top}px`, left: `${rescheduleMenuPos.left}px` }}
          >
            <button
              type="button"
              role="menuitem"
              autoFocus
              onClick={() => handleReschedule(1)}
              className={MENU_ITEM}
            >
              <span className="text-blue-400 text-xs">→</span>
              <span>Tomorrow</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => handleReschedule(7)}
              className={MENU_ITEM}
            >
              <span className="text-blue-400 text-xs">→</span>
              <span>Next Week</span>
            </button>
          </div>
        </>,
        document.body
      )}

      {/* Due Date Quick-Change Portal */}
      {datePickerOpen && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setDatePickerOpen(false)} />
          <div
            className="fixed bg-slate-800/95 backdrop-blur-sm rounded-xl border border-white/10 shadow-xl z-50 p-3"
            style={{ top: `${datePickerPos.top}px`, left: `${datePickerPos.left}px` }}
          >
            <input
              type="date"
              aria-label="Due date"
              title="Pick a date, or type one and press Enter"
              defaultValue={task.dueDate?.split('T')[0] || ''}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitTypedDate();
                } else if (e.key !== 'Escape' && e.key !== 'Tab') {
                  dateTypedRef.current = true;
                }
              }}
              onChange={(e) => {
                // Typed dates fire change per segment (e.g. year "0002") → wait for Enter; picker clicks save at once
                if (dateTypedRef.current) pendingDateRef.current = e.target.value;
                else handleDateChange(e.target.value);
              }}
              className="px-2 py-1.5 bg-slate-700 border border-white/20 rounded-lg text-white text-sm focus:outline-none focus:border-white/50 focus:ring-1 focus:ring-white/70"
              autoFocus
            />
          </div>
        </>,
        document.body
      )}
    </div>
  );
};

export default TaskCard;
