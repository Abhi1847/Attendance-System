import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAppData } from '../../context/AppDataContext';
import { useToast } from '../../context/ToastContext';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { FileUpload } from '../../components/common/FileUpload';
import {
  calculateLeaveDays,
  calculateDeductionConsumption,
  getLeaveSummary,
  checkOverlappingLeave
} from '../../utils/leaveCalculations';
import { LeaveType, LLCCoverageAssignment } from '../../types';
import {
  CalendarPlus,
  Calendar,
  Clock,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  FileText,
  Send,
  Info,
  Building2,
  Phone,
  Users,
  Plus,
  Trash2,
  X
} from 'lucide-react';

export const ApplyLeavePage: React.FC = () => {
  const { user } = useAuth();
  const { employees, settings, leaveRequests, getEmployeeBalance, createLeaveRequest } = useAppData();
  const { success, error } = useToast();
  const navigate = useNavigate();

  const employeeId = user?.employeeId || 'EMP002';
  const currentEmp = employees.find(e => e.id === employeeId);
  const availableReplacements = employees.filter(e => e.id !== employeeId && e.status !== 'Terminated');
  const knownLlcs = Array.from(new Set(employees.map(e => e.llcName).filter(Boolean))) as string[];

  const balance = getEmployeeBalance(employeeId);
  const balanceSummary = getLeaveSummary(balance);

  // Form State
  const [leaveType, setLeaveType] = useState<LeaveType>('Vacation');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [llcCoverages, setLlcCoverages] = useState<LLCCoverageAssignment[]>([
    {
      id: `COV-${Date.now()}`,
      llcName: currentEmp?.llcName || '',
      llcContact: '',
      replacementEmployees: []
    }
  ]);
  const [customRepInputs, setCustomRepInputs] = useState<Record<string, string>>({});
  const [uploadedFile, setUploadedFile] = useState<{
    name: string;
    size: string;
    type: string;
    dataUrl: string;
  } | null>(null);

  const handleAddLlcCoverage = () => {
    setLlcCoverages(prev => [
      ...prev,
      {
        id: `COV-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        llcName: '',
        llcContact: '',
        replacementEmployees: []
      }
    ]);
  };

  const handleRemoveLlcCoverage = (covId: string) => {
    if (llcCoverages.length <= 1) return;
    setLlcCoverages(prev => prev.filter(c => c.id !== covId));
  };

  const handleUpdateLlcField = (covId: string, field: 'llcName' | 'llcContact', val: string) => {
    setLlcCoverages(prev => prev.map(c => (c.id === covId ? { ...c, [field]: val } : c)));
  };

  const handleAddReplacementFromSelect = (covId: string, empId: string) => {
    if (!empId) return;
    const emp = employees.find(e => e.id === empId);
    if (!emp) return;
    setLlcCoverages(prev =>
      prev.map(c => {
        if (c.id !== covId) return c;
        if (c.replacementEmployees.some(r => r.id === emp.id || r.name.toLowerCase() === emp.name.toLowerCase())) {
          return c;
        }
        return {
          ...c,
          replacementEmployees: [...c.replacementEmployees, { id: emp.id, name: emp.name }]
        };
      })
    );
  };

  const handleAddCustomReplacement = (covId: string) => {
    const rawName = (customRepInputs[covId] || '').trim();
    if (!rawName) return;
    setLlcCoverages(prev =>
      prev.map(c => {
        if (c.id !== covId) return c;
        if (c.replacementEmployees.some(r => r.name.toLowerCase() === rawName.toLowerCase())) {
          return c;
        }
        return {
          ...c,
          replacementEmployees: [...c.replacementEmployees, { name: rawName }]
        };
      })
    );
    setCustomRepInputs(prev => ({ ...prev, [covId]: '' }));
  };

  const handleRemoveReplacement = (covId: string, repIndex: number) => {
    setLlcCoverages(prev =>
      prev.map(c => {
        if (c.id !== covId) return c;
        return {
          ...c,
          replacementEmployees: c.replacementEmployees.filter((_, idx) => idx !== repIndex)
        };
      })
    );
  };

  // Calculations Memo
  const calculation = useMemo(() => {
    return calculateLeaveDays(startDate, endDate, settings.weeklyOffDays);
  }, [startDate, endDate, settings.weeklyOffDays]);

  // Projected Balance & Deductions Memo
  const projected = useMemo(() => {
    if (!calculation.isValid || calculation.deductibleDays <= 0) {
      return {
        isPossible: true,
        projectedRemaining: balanceSummary.totalRemaining,
        fromCurrent: 0,
        fromCarryForward: 0
      };
    }

    if (leaveType === 'Unpaid') {
      return {
        isPossible: true,
        projectedRemaining: balanceSummary.totalRemaining,
        fromCurrent: 0,
        fromCarryForward: 0
      };
    }

    const consumption = calculateDeductionConsumption(balance, calculation.deductibleDays);
    return {
      isPossible: consumption.isPossible,
      projectedRemaining: (balanceSummary.annualAllocation - consumption.newCurrentYearTaken) +
        (balanceSummary.carryForwardAllocation - consumption.newCarryForwardTaken),
      fromCurrent: consumption.fromCurrentYear,
      fromCarryForward: consumption.fromCarryForward
    };
  }, [calculation, balance, balanceSummary, leaveType]);

  // Overlapping Validation Memo
  const hasOverlap = useMemo(() => {
    if (!startDate || !endDate) return false;
    const myExisting = leaveRequests.filter(r => r.employeeId === employeeId);
    return checkOverlappingLeave(startDate, endDate, myExisting);
  }, [startDate, endDate, leaveRequests, employeeId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!startDate || !endDate) {
      error('Please select both start and end dates.');
      return;
    }

    if (!calculation.isValid) {
      error(calculation.errorMessage || 'Invalid date range.');
      return;
    }

    if (hasOverlap) {
      error('You already have an existing leave request that overlaps with these dates.');
      return;
    }

    if (calculation.deductibleDays <= 0) {
      error('The selected date range consists only of weekly off days.');
      return;
    }

    if (leaveType !== 'Unpaid' && !projected.isPossible) {
      error(`Insufficient leave balance! You have ${balanceSummary.totalRemaining} days remaining, but requested ${calculation.deductibleDays} days.`);
      return;
    }

    if (settings.requireLeaveReason && !reason.trim()) {
      error('Please provide a reason for your leave.');
      return;
    }

    // Validate Multi-LLC Coverage
    for (let i = 0; i < llcCoverages.length; i++) {
      const cov = llcCoverages[i];
      if (!cov.llcName.trim()) {
        error(`Please enter the LLC Name for coverage entry #${i + 1}.`);
        return;
      }
      if (!cov.llcContact.trim()) {
        error(`Please enter the LLC Contact Detail for "${cov.llcName}".`);
        return;
      }
      if (cov.replacementEmployees.length === 0) {
        error(`Please assign at least one replacement employee for "${cov.llcName}".`);
        return;
      }
    }

    createLeaveRequest({
      employeeId,
      employeeName: user?.name || 'Sarah Johnson',
      department: user?.department || 'Product Design',
      leaveType,
      startDate,
      endDate,
      durationType: 'Full Day',
      calendarDays: calculation.calendarDays,
      deductibleDays: calculation.deductibleDays,
      weeklyOffDaysExcluded: calculation.weeklyOffDaysCount,
      reason,
      llcCoverages: llcCoverages.map(c => ({
        ...c,
        llcName: c.llcName.trim(),
        llcContact: c.llcContact.trim()
      })),
      attachmentName: uploadedFile?.name,
      attachmentUrl: uploadedFile?.dataUrl,
      attachmentSize: uploadedFile?.size,
      attachmentType: uploadedFile?.type
    });

    success('Leave request submitted successfully! Pending administrator review.');
    navigate('/employee/leave-history');
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <Breadcrumbs items={[{ label: 'Employee' }, { label: 'Apply for Leave' }]} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight">Apply for Leave</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Submit a new leave application. Deductions automatically exclude configured weekly off days (Sundays).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Application Form */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-6 sm:p-8 border border-gray-100 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Leave Type */}
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1.5">Leave Type</label>
              <select
                value={leaveType}
                onChange={e => setLeaveType(e.target.value as LeaveType)}
                className="w-full p-3 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:border-blue-600 bg-gray-50/50"
              >
                <option value="Vacation">Vacation</option>
                <option value="Unpaid">Unpaid</option>
              </select>
            </div>

            {/* Date Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1.5">Start Date</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-blue-600 bg-gray-50/50"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-700 block mb-1.5">End Date</label>
                <input
                  type="date"
                  required
                  min={startDate}
                  value={endDate}
                  onChange={e => setEndDate(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-blue-600 bg-gray-50/50"
                />
              </div>
            </div>

            {/* Dynamic Calculation Feedback Pill */}
            {startDate && endDate && (
              <div
                className={`p-4 rounded-2xl border text-xs leading-relaxed ${
                  !calculation.isValid || hasOverlap || (leaveType !== 'Unpaid' && !projected.isPossible)
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-blue-50/60 border-blue-200 text-blue-900'
                }`}
              >
                <div className="flex items-center space-x-2 font-bold mb-1">
                  <Info className="w-4 h-4 flex-shrink-0" />
                  <span>Calculation Summary</span>
                </div>

                {hasOverlap && (
                  <p className="font-semibold text-rose-700">
                    ⚠️ Date Conflict: You have an existing request during this period.
                  </p>
                )}

                {!calculation.isValid && calculation.errorMessage && (
                  <p className="font-semibold text-rose-700">⚠️ {calculation.errorMessage}</p>
                )}

                {calculation.isValid && !hasOverlap && (
                  <div className="space-y-1">
                    <p>
                      Total Calendar Days: <b>{calculation.calendarDays} day(s)</b>
                    </p>
                    {calculation.weeklyOffDaysCount > 0 && (
                      <p className="text-emerald-700 font-medium">
                        ✓ Excluded Weekly Off Days (Sunday): <b>{calculation.weeklyOffDaysCount} day(s)</b>
                      </p>
                    )}
                    <p className="text-sm font-extrabold text-blue-700">
                      Actual Leave Deduction: {leaveType === 'Unpaid' ? '0 day(s) (Unpaid)' : `${calculation.deductibleDays} day(s)`}
                    </p>
                    {leaveType !== 'Unpaid' && !projected.isPossible && (
                      <p className="font-bold text-rose-700 mt-1">
                        ❌ Insufficient balance! You only have {balanceSummary.totalRemaining} days remaining.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Multi-LLC Coverage & Replacement Employees */}
            <div className="p-4 rounded-2xl border border-gray-200 bg-gray-50/60 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-gray-900 flex items-center space-x-1.5">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    <span>LLC Coverage &amp; Replacement Employees</span>
                    <span className="text-rose-500">*</span>
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Add each LLC you work at, its contact details, and assign one or more replacement employees to cover for you.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddLlcCoverage}
                  className="inline-flex items-center px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition flex-shrink-0 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add Another LLC
                </button>
              </div>

              <datalist id="known-llc-options">
                {knownLlcs.map(llc => (
                  <option key={llc} value={llc} />
                ))}
              </datalist>

              <div className="space-y-3">
                {llcCoverages.map((cov, idx) => (
                  <div key={cov.id} className="p-4 rounded-2xl bg-white border border-gray-200 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                        LLC Assignment #{idx + 1}
                      </span>
                      {llcCoverages.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveLlcCoverage(cov.id)}
                          className="inline-flex items-center text-[11px] font-semibold text-rose-600 hover:text-rose-700 px-2 py-1 rounded-lg hover:bg-rose-50 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-semibold text-gray-700 block mb-1">
                          LLC Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          list="known-llc-options"
                          value={cov.llcName}
                          onChange={e => handleUpdateLlcField(cov.id, 'llcName', e.target.value)}
                          placeholder="e.g. Acme Solutions LLC"
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-600 bg-gray-50/50"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-gray-700 block mb-1">
                          LLC Contact Detail <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <Phone className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            required
                            value={cov.llcContact}
                            onChange={e => handleUpdateLlcField(cov.id, 'llcContact', e.target.value)}
                            placeholder="Site manager name, phone or email"
                            className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-600 bg-gray-50/50"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1.5">
                        Replacement Employee(s) at This LLC <span className="text-rose-500">*</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value=""
                          onChange={e => handleAddReplacementFromSelect(cov.id, e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-gray-50/50 focus:outline-none focus:border-blue-600"
                        >
                          <option value="">+ Select employee from directory...</option>
                          {availableReplacements.map(emp => (
                            <option key={emp.id} value={emp.id}>
                              {emp.name} ({emp.llcName || emp.id})
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center space-x-1.5">
                          <input
                            type="text"
                            value={customRepInputs[cov.id] || ''}
                            onChange={e => setCustomRepInputs(prev => ({ ...prev, [cov.id]: e.target.value }))}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddCustomReplacement(cov.id);
                              }
                            }}
                            placeholder="Or type employee name & Add"
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs bg-gray-50/50 focus:outline-none focus:border-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddCustomReplacement(cov.id)}
                            className="px-3 py-2 rounded-xl bg-gray-800 hover:bg-gray-900 text-white text-xs font-semibold flex-shrink-0 transition"
                          >
                            Add
                          </button>
                        </div>
                      </div>

                      {cov.replacementEmployees.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 mt-2.5">
                          {cov.replacementEmployees.map((rep, repIdx) => (
                            <span
                              key={`${rep.name}-${repIdx}`}
                              className="inline-flex items-center px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-semibold"
                            >
                              <Users className="w-3 h-3 mr-1 text-blue-600" />
                              {rep.name}
                              <button
                                type="button"
                                onClick={() => handleRemoveReplacement(cov.id, repIdx)}
                                className="ml-1.5 text-blue-500 hover:text-rose-600 transition"
                                title="Remove replacement"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-amber-700 mt-1.5">
                          No replacement employee added yet for this LLC. Add one or more employees above.
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Reason Text */}
            <div>
              <label className="text-xs font-semibold text-gray-700 block mb-1.5">
                Reason for Leave {settings.requireLeaveReason && <span className="text-rose-500">*</span>}
              </label>
              <textarea
                required={settings.requireLeaveReason}
                rows={3}
                value={reason}
                onChange={e => setReason(e.target.value)}
                placeholder="State the purpose of your leave request..."
                className="w-full p-3 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-blue-600 bg-gray-50/50"
              />
            </div>

            {/* Document Upload */}
            <div>
              <FileUpload
                onFileSelected={setUploadedFile}
                label="Optional Supporting Document (e.g. Medical Certificate, Flight Ticket)"
                helperText="Upload PDF or Image (max 5MB)"
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={!calculation.isValid || hasOverlap || (leaveType !== 'Unpaid' && !projected.isPossible)}
              className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-lg shadow-blue-600/30 transition flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4" />
              <span>Submit Leave Application</span>
            </button>
          </form>
        </div>

        {/* Live Balance Summary Side Panel */}
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider">Leave Balance Status</h3>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center p-3 rounded-xl bg-gray-50">
                <span className="text-gray-500">Current-Year Remaining</span>
                <span className="font-bold text-gray-900">{balanceSummary.currentYearRemaining} days</span>
              </div>

              <div className="flex justify-between items-center p-3 rounded-xl bg-blue-50/60 border border-blue-100">
                <span className="text-blue-900 font-medium">Merged Balance (15 Yrs)</span>
                <span className="font-bold text-blue-700">+{balanceSummary.carryForwardRemaining} days</span>
              </div>

              <div className="flex justify-between items-center p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="text-emerald-900 font-bold">Total Available Balance</span>
                <span className="font-extrabold text-emerald-700 text-base">{balanceSummary.totalRemaining} days</span>
              </div>
            </div>

            {calculation.isValid && calculation.deductibleDays > 0 && leaveType !== 'Unpaid' && (
              <div className="pt-4 border-t border-gray-100 space-y-2 text-xs">
                <h4 className="font-bold text-gray-800">Projected Consumption</h4>
                <div className="p-3 bg-gray-50 rounded-xl space-y-1 text-[11px] text-gray-600">
                  <div className="flex justify-between">
                    <span>From Current-Year:</span>
                    <span className="font-semibold text-gray-900">{projected.fromCurrent} days</span>
                  </div>
                  <div className="flex justify-between">
                    <span>From Merged Balance (15 Yrs):</span>
                    <span className="font-semibold text-gray-900">{projected.fromCarryForward} days</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-gray-200 font-bold text-gray-900">
                    <span>Balance Remaining After Leave:</span>
                    <span className={projected.projectedRemaining < 0 ? 'text-rose-600' : 'text-emerald-600'}>
                      {projected.projectedRemaining} days
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Policy Hints Card */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-3xl p-6 shadow-md space-y-3 text-xs leading-relaxed">
            <div className="flex items-center space-x-2 text-blue-400 font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>Leave Rules &amp; Priority</span>
            </div>
            <ul className="space-y-2 text-slate-300 list-disc list-inside text-[11px]">
              <li>Minimum baseline is 14 annual leave days per year (current quota: {balanceSummary.annualAllocation} days).</li>
              <li>Unused remaining leave merges across years for up to 15 years instead of 1-year expiry.</li>
              <li>Current-year quota is consumed before merged balance.</li>
              <li>If Present on the same day of leave, you can initiate cancellation until 6:00 PM.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
