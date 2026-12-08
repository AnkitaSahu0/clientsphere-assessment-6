'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Clock, Plus } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { PageHeader, StatusPill } from '@/components/UiPrimitives';

interface TaskRow {
  id: string;
  title: string;
  description: string | null;
  priority: string;
  status: string;
  due_at: string | null;
  assigned_to_name: string | null;
}

interface ActivityRow {
  id: string;
  entity_type: string;
  activity_type: string;
  subject: string;
  body: string | null;
  occurred_at: string;
  created_by_name: string | null;
}

export default function ActivitiesPage() {
  const qc = useQueryClient();
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState('high');

  const tasksQuery = useQuery({
    queryKey: ['tasks'],
    queryFn: () => apiFetch<{ data: TaskRow[] }>('/tasks'),
  });

  const activitiesQuery = useQuery({
    queryKey: ['activities'],
    queryFn: () => apiFetch<{ data: ActivityRow[] }>('/activities'),
  });

  const createTaskMutation = useMutation({
    mutationFn: () =>
      apiFetch('/tasks', {
        method: 'POST',
        body: JSON.stringify({ title: taskTitle, priority: taskPriority }),
      }),
    onSuccess: () => {
      setTaskTitle('');
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['sales-intelligence'] });
    },
  });

  const toggleTaskMutation = useMutation({
    mutationFn: (task: TaskRow) =>
      apiFetch(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: task.status === 'completed' ? 'open' : 'completed',
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks'] });
      qc.invalidateQueries({ queryKey: ['sales-intelligence'] });
    },
  });

  const tasks = tasksQuery.data?.data ?? [];
  const activities = activitiesQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Customer Engagement"
        title="Activities &amp; Follow-Up Tasks"
        description="Unified timeline of calls, emails, meetings, stage transitions, and assigned tasks."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 lg:col-span-5">
          <h2 className="text-base font-bold text-[#0f172a]">Tasks Queue</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createTaskMutation.mutate();
            }}
            className="mt-3 flex gap-2"
          >
            <input
              required
              placeholder="New follow-up task..."
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="flex-1 rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs"
            />
            <select
              value={taskPriority}
              onChange={(e) => setTaskPriority(e.target.value)}
              className="rounded-lg border border-[#cbd5e1] px-2 py-2 text-xs"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center rounded-lg bg-[#2563eb] px-3 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-4 space-y-2">
            {tasks.map((task) => {
              const done = task.status === 'completed';
              return (
                <div
                  key={task.id}
                  className="flex items-start gap-3 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3 text-xs"
                >
                  <button
                    type="button"
                    aria-label={`Toggle ${task.title}`}
                    onClick={() => toggleTaskMutation.mutate(task)}
                    className="mt-0.5 text-[#2563eb]"
                  >
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 text-[#2563eb]" />
                    ) : (
                      <Circle className="h-4 w-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className={`font-bold ${done ? 'line-through text-[#64748b]' : 'text-[#0f172a]'}`}>
                      {task.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#64748b]">
                      <StatusPill
                        label={task.priority}
                        tone={task.priority === 'urgent' || task.priority === 'high' ? 'amber' : 'neutral'}
                      />
                      <span>· {task.assigned_to_name ?? 'Unassigned'}</span>
                      {task.due_at && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(task.due_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-xl border border-[#e2e8f0] bg-white p-5 lg:col-span-7">
          <h2 className="text-base font-bold text-[#0f172a]">Recent Activity Timeline</h2>
          <div className="mt-4 space-y-2.5">
            {activities.map((a) => (
              <div
                key={a.id}
                className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <StatusPill label={a.activity_type} tone="obsidian" />
                    <span className="font-bold text-[#0f172a]">{a.subject}</span>
                  </div>
                  <span className="text-[11px] text-[#64748b]">
                    {new Date(a.occurred_at).toLocaleString()}
                  </span>
                </div>
                {a.body && <p className="mt-1.5 text-[#475569]">{a.body}</p>}
                <div className="mt-1 text-[11px] text-[#64748b]">
                  Entity: {a.entity_type} · Logged by {a.created_by_name ?? 'System / Webhook'}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
