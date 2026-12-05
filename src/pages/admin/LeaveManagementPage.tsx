import React, { useState } from 'react';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ConfirmationModal } from '../../components/common/ConfirmationModal';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { formatDate } from '../../utils/dateUtils';
import {
  ClipboardList,
  Check,
  X,
  Eye,
  FileText,
  Search,
  Filter,
  Download,
  AlertCircle,
  Building2,
  Phone,
  Users
} from 'lucide-react';
import { LeaveRequest } from '../../types';

export const LeaveManagementPage: React.FC = () => {
  const { leaveRequests, approveLeave, rejectLeave, approveLeaveCancellation, rejectLeaveCancellation } = useAppData();
  const { success, error } = useToast();

  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRequest, setSelectedRequest] = useState<LeaveRequest | null>(null);
  const [modalAction, setModalAction] = useState<'approve' | 'reject' | 'approveCancel' | 'rejectCancel' | 'view' | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const pendingQueue = leaveRequests.filter(
    req => req.status === 'Pending' || req.status === 'Cancellation Requested'
  );
  const cancellationCount = pendingQueue.filter(r => r.status === 'Cancellation Requested').length;

  const filteredRequests = pendingQueue.filter(req => {
    const matchesStatus = filterStatus === 'All' || req.status === filterStatus;
    const matchesSearch =
      req.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      req.id.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  const handleApprove = () => {
    if (!selectedRequest) return;
    const res = approveLeave(selectedRequest.id, 'System Admin');
    if (res.success) {
      success(res.message);
    } else {
      error(res.message);
    }
    setModalAction(null);
    setSelectedRequest(null);
  };

  const handleReject = () => {
    if (!selectedRequest) return;
    const ok = rejectLeave(selectedRequest.id, rejectionReason, 'System Admin');
    if (ok) {
      success(`Leave request ${selectedRequest.id} has been rejected.`);
    } else {
      error('Failed to reject leave request.');
    }
    setModalAction(null);
    setSelectedRequest(null);
    setRejectionReason('');
  };

  const handleApproveCancellation = () => {
    if (!selectedRequest) return;
    const res = approveLeaveCancellation(selectedRequest.id, 'System Admin');
    if (res.success) {
      success(res.message);
    } else {
      error(res.message);
    }
    setModalAction(null);
    setSelectedRequest(null);
  };

  const handleRejectCancellation = () => {
    if (!selectedRequest) return;
    const ok = rejectLeaveCancellation(selectedRequest.id, rejectionReason, 'System Admin');
    if (ok) {
      success(`Cancellation request for ${selectedRequest.id} declined; leave remains Approved.`);
    } else {
      error('Failed to decline cancellation request.');
    }
    setModalAction(null);
    setSelectedRequest(null);
    setRejectionReason('');
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <Breadcrumbs items={[{ label: 'Admin' }, { label: 'Leave Requests' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight">Leave Approvals & Requests</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Evaluate, approve, or decline pending leave requests. Approved and declined leaves are recorded in Leave History.
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by employee, ID..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-xl text-xs border border-gray-200 focus:outline-none focus:border-blue-600 bg-gray-50/50"
          />
        </div>

        {cancellationCount > 0 ? (
          <div className="flex items-center space-x-2 overflow-x-auto">
            <span className="text-xs text-gray-500 font-medium whitespace-nowrap">Queue Filter:</span>
            <div className="flex space-x-1 bg-gray-100 p-1 rounded-xl text-xs font-semibold">
              {['All', 'Pending', 'Cancellation Requested'].map(st => (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap ${filterStatus === st
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-gray-500 hover:text-gray-900'
                    }`}
                >
                  {st === 'All' ? 'All Pending' : st}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <span className="inline-flex items-center px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold">
            Pending Only ({filteredRequests.length})
          </span>
        )}
      </div>

      {/* Requests Table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50/70 text-gray-600 font-semibold uppercase tracking-wider text-[11px] border-b border-gray-100">
              <tr>
                <th className="px-5 py-3.5">Request ID</th>
                <th className="px-5 py-3.5">Employee</th>
                <th className="px-5 py-3.5">Leave Type</th>
                <th className="px-5 py-3.5">Duration</th>
                <th className="px-5 py-3.5 text-center">Calendar Days</th>
                <th className="px-5 py-3.5 text-center">Deductible Days</th>
                <th className="px-5 py-3.5">Dates</th>
                <th className="px-5 py-3.5">Attachment</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700">
              {filteredRequests.map(req => (
                <tr key={req.id} className="hover:bg-gray-50/50 transition">
                  <td className="px-5 py-4 font-mono font-bold text-gray-900">{req.id}</td>
                  <td className="px-5 py-4 font-semibold text-gray-900">
                    <div>
                      <span>{req.employeeName}</span>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className="font-medium text-gray-900 block">{req.leaveType}</span>
                    {req.llcCoverages && req.llcCoverages.length > 0 && (
                      <span className="text-[10px] text-blue-600 font-medium block mt-0.5">
                        {req.llcCoverages.length} LLC(s) covered
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4 font-medium">{req.durationType || 'Full Day'}</td>
                  <td className="px-5 py-4 text-center font-semibold text-gray-700">{req.calendarDays}d</td>
                  <td className="px-5 py-4 text-center">
                    <span className="font-bold text-blue-700 text-sm">{req.deductibleDays}d</span>
                    {req.weeklyOffDaysExcluded > 0 && (
                      <span className="text-[10px] text-gray-400 block font-normal">
                        ({req.weeklyOffDaysExcluded} off day excluded)
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-gray-600">
                    {formatDate(req.startDate)}
                    {req.startDate !== req.endDate && ` to ${formatDate(req.endDate)}`}
                  </td>
                  <td className="px-5 py-4">
                    {req.attachmentName ? (
                      <span className="inline-flex items-center text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                        <FileText className="w-3.5 h-3.5 mr-1" />
                        {req.attachmentName.slice(0, 12)}...
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <StatusBadge status={req.status} />
                  </td>
                  <td className="px-5 py-4 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      onClick={() => {
                        setSelectedRequest(req);
                        setModalAction('view');
                      }}
                      className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 transition"
                      title="View Details"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {req.status === 'Pending' && (
                      <>
                        <button
                          onClick={() => {
                            setSelectedRequest(req);
                            setModalAction('approve');
                          }}
                          className="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition"
                          title="Approve"
                        >
                          <Check className="w-3.5 h-3.5 mr-1" />
                          Approve
                        </button>
                        <button
                          onClick={() => {
                            setSelectedRequest(req);
                            setModalAction('reject');
                          }}
                          className="inline-flex items-center px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs border border-rose-200 transition"
                          title="Reject"
                        >
                          <X className="w-3.5 h-3.5 mr-1" />
                          Reject
                        </button>
                      </>
                    )}
                    {req.status === 'Cancellation Requested' && (
                      <>
                        <button
                          onClick={() => {
                            setSelectedRequest(req);
                            setModalAction('approveCancel');
                          }}
                          className="inline-flex items-center px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs shadow-xs transition"
                          title="Approve Cancellation & Refund Balance"
                        >
                          <Check className="w-3.5 h-3.5 mr-1" />
                          Approve Cancel
                        </button>
                        <button
                          onClick={() => {
                            setSelectedRequest(req);
                            setModalAction('rejectCancel');
                          }}
                          className="inline-flex items-center px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs border border-rose-200 transition"
                          title="Decline Cancellation"
                        >
                          <X className="w-3.5 h-3.5 mr-1" />
                          Decline
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {filteredRequests.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-6 py-12 text-center text-gray-400">
                    No leave requests match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Details Modal */}
      {modalAction === 'view' && selectedRequest && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-gray-950/60 backdrop-blur-xs transition-opacity"
              onClick={() => setModalAction(null)}
            />
            <div className="relative transform overflow-hidden rounded-3xl bg-white text-left shadow-2xl transition-all sm:my-8 sm:w-full sm:max-w-lg border border-gray-100 p-6 z-10">
              <div className="flex items-start justify-between pb-4 border-b border-gray-100">
                <div>
                  <span className="text-[11px] font-mono text-gray-400">ID: {selectedRequest.id}</span>
                  <h3 className="text-lg font-bold text-gray-900 mt-0.5">Leave Application Details</h3>
                </div>
                <StatusBadge status={selectedRequest.status} />
              </div>

              <div className="py-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 bg-gray-50 rounded-xl">
                    <span className="text-gray-400 uppercase text-[10px] font-semibold block">Employee</span>
                    <span className="font-bold text-gray-900">{selectedRequest.employeeName}</span>
                  </div>
                  <div className="p-2.5 bg-gray-50 rounded-xl">
                    <span className="text-gray-400 uppercase text-[10px] font-semibold block">Leave Type</span>
                    <span className="font-bold text-blue-700">{selectedRequest.leaveType}</span>
                    <span className="block text-[10px] text-gray-400">{selectedRequest.durationType}</span>
                  </div>
                </div>

                <div className="p-3 bg-gray-50 rounded-xl">
                  <span className="text-gray-400 uppercase text-[10px] font-semibold block">Date Duration</span>
                  <p className="font-semibold text-gray-800 mt-0.5">
                    {selectedRequest.startDate} to {selectedRequest.endDate}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-1">
                    Calendar Days: <b>{selectedRequest.calendarDays}</b> | Weekly Off Excluded: <b>{selectedRequest.weeklyOffDaysExcluded}</b> | Deductible: <b>{selectedRequest.deductibleDays} day(s)</b>
                  </p>
                </div>

                <div className="p-3 bg-gray-50 rounded-xl">
                  <span className="text-gray-400 uppercase text-[10px] font-semibold block">Reason</span>
                  <p className="text-gray-700 mt-1 leading-relaxed">{selectedRequest.reason}</p>
                </div>

                {selectedRequest.llcCoverages && selectedRequest.llcCoverages.length > 0 && (
                  <div className="p-3 bg-blue-50/50 border border-blue-100 rounded-xl space-y-2">
                    <span className="text-blue-900 uppercase text-[10px] font-bold flex items-center space-x-1">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>LLC Coverage &amp; Replacement Employees</span>
                    </span>
                    <div className="space-y-2">
                      {selectedRequest.llcCoverages.map((cov, idx) => (
                        <div key={cov.id || idx} className="p-2.5 bg-white rounded-xl border border-blue-100 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-gray-900">{cov.llcName}</span>
                            <span className="text-[11px] text-gray-500 flex items-center">
                              <Phone className="w-3 h-3 mr-1 text-gray-400" />
                              {cov.llcContact}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1 pt-1">
                            {cov.replacementEmployees.map((rep, rIdx) => (
                              <span
                                key={rIdx}
                                className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-semibold"
                              >
                                <Users className="w-2.5 h-2.5 mr-1" />
                                {rep.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedRequest.cancellationReason && (
                  <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-indigo-900">
                    <span className="text-indigo-700 uppercase text-[10px] font-semibold block">
                      Same-Day Cancellation Request ({selectedRequest.cancellationRequestedAt})
                    </span>
                    <p className="mt-1">{selectedRequest.cancellationReason}</p>
                  </div>
                )}

                {selectedRequest.rejectionReason && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800">
                    <span className="text-rose-600 uppercase text-[10px] font-semibold block">Rejection Reason</span>
                    <p className="mt-1">{selectedRequest.rejectionReason}</p>
                  </div>
                )}

                {selectedRequest.attachmentName && (
                  <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-xl flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <FileText className="w-4 h-4 text-blue-600" />
                      <span className="font-medium text-blue-900">{selectedRequest.attachmentName}</span>
                    </div>
                    <span className="text-[11px] text-blue-600 font-semibold">{selectedRequest.attachmentSize || 'Document'}</span>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-gray-100 flex justify-end">
                <button
                  onClick={() => setModalAction(null)}
                  className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold hover:bg-gray-200 transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modals */}
      <ConfirmationModal
        isOpen={modalAction === 'approve'}
        title="Approve Leave Application"
        message={`Confirm approval for ${selectedRequest?.employeeName} (${selectedRequest?.deductibleDays} deductible days)? This will immediately deduct leave balance using Current-Year balance first, then Last 2-Year Merged Balance.`}
        confirmLabel="Approve Leave"
        variant="success"
        onConfirm={handleApprove}
        onCancel={() => setModalAction(null)}
      />

      <ConfirmationModal
        isOpen={modalAction === 'approveCancel'}
        title="Approve Same-Day Leave Cancellation"
        message={`Approve cancellation request for ${selectedRequest?.employeeName} (#${selectedRequest?.id})? Any deducted leave days will be refunded back to their balance.`}
        confirmLabel="Approve & Refund"
        variant="success"
        onConfirm={handleApproveCancellation}
        onCancel={() => setModalAction(null)}
      />

      <ConfirmationModal
        isOpen={modalAction === 'rejectCancel'}
        title="Decline Leave Cancellation"
        message={`Decline the cancellation request for ${selectedRequest?.employeeName}? The leave application will remain Approved.`}
        confirmLabel="Decline Cancellation"
        variant="danger"
        onConfirm={handleRejectCancellation}
        onCancel={() => {
          setModalAction(null);
          setRejectionReason('');
        }}
      >
        <div className="mt-3">
          <label className="text-xs font-semibold text-gray-700 block mb-1">Reason</label>
          <textarea
            value={rejectionReason}
            onChange={e => setRejectionReason(e.target.value)}
            rows={2}
            placeholder="Reason for declining cancellation..."
            className="w-full p-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-rose-500"
          />
        </div>
      </ConfirmationModal>

      <ConfirmationModal
        isOpen={modalAction === 'reject'}
        title="Reject Leave Application"
        message={`Are you sure you want to reject the leave request for ${selectedRequest?.employeeName}? No leave balance will be deducted.`}
        confirmLabel="Reject"
        variant="danger"
        onConfirm={handleReject}
        onCancel={() => {
          setModalAction(null);
          setRejectionReason('');
        }}
      >
        <div className="mt-3">
          <label className="text-xs font-semibold text-gray-700 block mb-1">Rejection Reason</label>
          <textarea
            value={rejectionReason}
            onChange={e => setRejectionReason(e.target.value)}
            rows={3}
            placeholder="Provide constructive reason for employee notification..."
            className="w-full p-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-rose-500"
          />
        </div>
      </ConfirmationModal>
    </div>
  );
};

