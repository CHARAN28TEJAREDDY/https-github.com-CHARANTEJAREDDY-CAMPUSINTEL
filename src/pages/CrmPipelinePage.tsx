import { useState } from 'react';
import {
  Ban,
  Calendar,
  CheckCircle2,
  Kanban,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { CrmStage, OutreachChannel } from '../types/campus';

const STAGES: CrmStage[] = [
  'Identified',
  'Outreach Sent',
  'In Conversation',
  'Proposal Sent',
  'Follow-Up Due',
  'Partnered',
  'On Hold',
];

export function CrmPipelinePage() {
  const {
    colleges,
    crmPipeline,
    followups,
    updateCrmEntry,
    createFollowUp,
    toggleFollowUpStatus,
    deleteFollowUp,
    openCollegeProfile,
    openOutreachForCollege,
  } = useWorkspace();

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [newTaskCollegeId, setNewTaskCollegeId] = useState(colleges[0]?.id || 'vnrvjiet-hyderabad');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDate, setNewTaskDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [newTaskChannel, setNewTaskChannel] = useState<OutreachChannel>('phone');

  const handleAddFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const c = colleges.find((x) => x.id === newTaskCollegeId);
    await createFollowUp({
      collegeId: newTaskCollegeId,
      collegeName: c?.shortName || newTaskCollegeId,
      branch: 'ALL',
      title: newTaskTitle.trim(),
      dueDate: newTaskDate,
      dueTime: '11:00 AM',
      channel: newTaskChannel,
      priority: 'High',
    });
    setNewTaskTitle('');
  };

  return (
    <div className="space-y-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            CRM Pipeline &amp; Follow-up Tasks
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Automatically synced with Outreach Communication Logs and real-time Firestore state.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 self-start">
          <button
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              viewMode === 'kanban' ? 'bg-rose-600 text-white' : 'text-slate-600'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            Kanban
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
              viewMode === 'table' ? 'bg-rose-600 text-white' : 'text-slate-600'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            Table
          </button>
        </div>
      </div>

      {/* Kanban or Table Pipeline */}
      {viewMode === 'kanban' ? (
        <div className="flex gap-4 overflow-x-auto pb-3 scrollbar-thin">
          {STAGES.map((stage) => {
            const items = crmPipeline.filter((p) => p.stage === stage);
            return (
              <div
                key={stage}
                className="w-72 shrink-0 bg-slate-100/70 border border-slate-200 rounded-2xl p-3 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-slate-800">{stage}</span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[11px] font-bold text-slate-600">
                    {items.length}
                  </span>
                </div>

                <div className="space-y-2.5 max-h-[520px] overflow-y-auto scrollbar-thin">
                  {items.map((item) => (
                    <div
                      key={item.collegeId}
                      className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          onClick={() => openCollegeProfile(item.collegeId, 'overview')}
                          className="text-xs font-bold text-slate-900 hover:text-rose-600 text-left leading-snug"
                        >
                          {item.collegeName}
                        </button>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-mono text-[10px] font-bold shrink-0">
                          {item.opportunityScore}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.city}, {item.state} · {item.primaryBranch}
                      </div>
                      {item.latestActivitySummary && (
                        <div className="text-[11px] text-slate-700 bg-slate-50 border border-slate-100 rounded-lg p-2">
                          {item.latestActivitySummary}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-1.5 pt-1">
                        <select
                          value={item.stage}
                          onChange={(e) =>
                            updateCrmEntry(item.collegeId, { stage: e.target.value as CrmStage })
                          }
                          className="text-[11px] px-2 py-1 rounded-lg border border-slate-200 bg-white outline-none"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => openOutreachForCollege(item.collegeId, item.primaryBranch)}
                          className="text-[11px] font-semibold text-rose-600 hover:underline"
                        >
                          Outreach
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500 font-semibold">
              <tr>
                <th className="py-3 px-4">Institution</th>
                <th className="py-3 px-3">Stage</th>
                <th className="py-3 px-3 text-center">Opp Score</th>
                <th className="py-3 px-3">Latest Activity</th>
                <th className="py-3 px-3 text-center">Do Not Contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {crmPipeline.map((item) => (
                <tr key={item.collegeId}>
                  <td className="py-3 px-4">
                    <button
                      onClick={() => openCollegeProfile(item.collegeId, 'overview')}
                      className="font-semibold text-slate-900 hover:text-rose-600"
                    >
                      {item.collegeName}
                    </button>
                    <div className="text-[11px] text-slate-500">
                      {item.city}, {item.state}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <select
                      value={item.stage}
                      onChange={(e) =>
                        updateCrmEntry(item.collegeId, { stage: e.target.value as CrmStage })
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs bg-white"
                    >
                      {STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-3 text-center font-mono font-bold text-emerald-700">
                    {item.opportunityScore}
                  </td>
                  <td className="py-3 px-3 text-slate-600 max-w-md truncate">
                    {item.latestActivitySummary || 'No outreach logged yet'}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      onClick={() =>
                        updateCrmEntry(item.collegeId, { doNotContact: !item.doNotContact })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                        item.doNotContact
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Ban className="w-3 h-3" />
                      {item.doNotContact ? 'Muted' : 'Active'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Follow-up Task Manager */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-rose-600" />
          <h2 className="font-display text-base font-bold text-slate-900">
            Scheduled Follow-ups ({followups.filter((f) => f.status === 'Pending').length} Pending)
          </h2>
        </div>

        <form onSubmit={handleAddFollowUp} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <select
            value={newTaskCollegeId}
            onChange={(e) => setNewTaskCollegeId(e.target.value)}
            className="sm:col-span-3 px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white outline-none"
          >
            {colleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortName}
              </option>
            ))}
          </select>
          <input
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="Follow-up action (e.g., Call TPO on ECE VLSI pilot)..."
            className="sm:col-span-5 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none"
          />
          <input
            type="date"
            value={newTaskDate}
            onChange={(e) => setNewTaskDate(e.target.value)}
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-xs outline-none"
          />
          <div className="sm:col-span-2 flex gap-2">
            <select
              value={newTaskChannel}
              onChange={(e) => setNewTaskChannel(e.target.value as OutreachChannel)}
              className="flex-1 px-2 py-2 rounded-xl border border-slate-200 text-xs bg-white"
            >
              <option value="phone">Phone</option>
              <option value="gmail">Gmail</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </form>

        <div className="divide-y divide-slate-100">
          {followups.map((fu) => (
            <div key={fu.id} className="py-3 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() =>
                    toggleFollowUpStatus(fu.id, fu.status === 'Pending' ? 'Completed' : 'Pending')
                  }
                  className={`p-1 rounded-md ${
                    fu.status === 'Completed'
                      ? 'text-emerald-600 bg-emerald-50'
                      : 'text-slate-400 hover:text-rose-600'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div
                    className={`font-semibold ${
                      fu.status === 'Completed' ? 'line-through text-slate-400' : 'text-slate-900'
                    }`}
                  >
                    {fu.title}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {fu.collegeName} · {fu.channel.toUpperCase()} · Due {fu.dueDate} ({fu.dueTime})
                  </div>
                </div>
              </div>
              <button
                onClick={() => deleteFollowUp(fu.id)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
