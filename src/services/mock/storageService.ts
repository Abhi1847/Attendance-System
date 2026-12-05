import {
  Employee,
  LeaveBalance,
  LeaveRequest,
  AttendanceRecord,
  DocumentItem,
  SystemSettings,
  ActivityLog,
  EmployeeInvitation,
  PasswordChangeRequest,
  User,
  UserRole
} from '../../types';
import {
  INITIAL_EMPLOYEES,
  INITIAL_LEAVE_BALANCES,
  INITIAL_LEAVE_REQUESTS,
  INITIAL_ATTENDANCE,
  INITIAL_DOCUMENTS,
  INITIAL_SETTINGS,
  INITIAL_ACTIVITY_LOGS
} from '../../data/initialData';
import { loadFromStorage, saveToStorage } from '../../utils/storageUtils';
import { calculateDeductionConsumption, parseLocalDate, formatLocalDate } from '../../utils/leaveCalculations';

const KEYS = {
  CURRENT_USER: 'attendflow_current_user',
  EMPLOYEES: 'attendflow_employees',
  LEAVE_BALANCES: 'attendflow_leave_balances',
  LEAVE_REQUESTS: 'attendflow_leave_requests',
  ATTENDANCE: 'attendflow_attendance',
  DOCUMENTS: 'attendflow_documents',
  SETTINGS: 'attendflow_settings',
  ACTIVITY_LOGS: 'attendflow_activity_logs',
  INVITATIONS: 'attendflow_invitations',
  PASSWORD_REQUESTS: 'attendflow_password_requests',
  REGISTERED_CREDENTIALS: 'attendflow_registered_credentials',
  REGISTERED_ADMINS: 'attendflow_registered_admins',
  CUSTOM_LLC_NAMES: 'attendflow_custom_llc_names',
  CUSTOM_REPLACEMENT_EMPLOYEES: 'attendflow_custom_replacement_employees'
};

// 1. AuthService
export const AuthService = {
  getRegisteredAdmins: (): Record<string, { id: string; name: string; email: string }> => {
    return loadFromStorage<Record<string, { id: string; name: string; email: string }>>(KEYS.REGISTERED_ADMINS, {
      'admin@demo.com': { id: 'ADMIN001', name: 'System Admin', email: 'admin@demo.com' }
    });
  },

  registerAdmin: (name: string, email: string): { id: string; name: string; email: string } => {
    const admins = AuthService.getRegisteredAdmins();
    const key = email.toLowerCase();
    const existing = admins[key];
    const adminRec = existing || {
      id: `ADMIN${String(Object.keys(admins).length + 1).padStart(3, '0')}`,
      name,
      email
    };
    admins[key] = adminRec;
    saveToStorage(KEYS.REGISTERED_ADMINS, admins);
    return adminRec;
  },

  login: async (email: string, role: 'admin' | 'employee', customPassword?: string): Promise<User> => {
    let user: User;
    if (role === 'admin') {
      const admins = AuthService.getRegisteredAdmins();
      const matchedAdmin = admins[(email || 'admin@demo.com').toLowerCase()];
      user = {
        id: matchedAdmin?.id || 'ADMIN001',
        name: matchedAdmin?.name || 'System Admin',
        email: email || 'admin@demo.com',
        role: 'admin',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        designation: 'Operations Director'
      };
    } else {
      // Check if user is an existing registered or demo employee
      const employees = EmployeeService.getEmployees();
      const matched = employees.find(e => e.email.toLowerCase() === email.toLowerCase());

      user = {
        id: matched?.id || 'EMP002',
        name: matched?.name || 'Sarah Johnson',
        email: email || 'employee@demo.com',
        role: 'employee',
        employeeId: matched?.id || 'EMP002',
        avatar: matched?.avatar || 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
        department: matched?.department || 'Product Design',
        designation: matched?.designation || 'Lead UI/UX Designer'
      };
    }
    saveToStorage(KEYS.CURRENT_USER, user);
    return user;
  },

  getCurrentUser: (): User | null => {
    return loadFromStorage<User | null>(KEYS.CURRENT_USER, null);
  },

  logout: async (): Promise<void> => {
    localStorage.removeItem(KEYS.CURRENT_USER);
  },

  getRegisteredCredentials: (): Record<string, string> => {
    return loadFromStorage<Record<string, string>>(KEYS.REGISTERED_CREDENTIALS, {
      'admin@demo.com': 'admin123',
      'employee@demo.com': 'employee123'
    });
  },

  setCredential: (email: string, pass: string): void => {
    const creds = AuthService.getRegisteredCredentials();
    creds[email.toLowerCase()] = pass;
    saveToStorage(KEYS.REGISTERED_CREDENTIALS, creds);
  }
};

// 2. SettingsService
export const SettingsService = {
  getSettings: (): SystemSettings => {
    const stored = loadFromStorage<SystemSettings>(KEYS.SETTINGS, INITIAL_SETTINGS);
    if (stored.carryForwardMergeYears === undefined || stored.carryForwardMergeYears === 15 || stored.carryForwardExpiry === '15 Years') {
      const migrated: SystemSettings = {
        ...stored,
        carryForwardExpiry: '2 Years',
        carryForwardMergeYears: 2
      };
      saveToStorage(KEYS.SETTINGS, migrated);
      return migrated;
    }
    return stored;
  },

  updateSettings: (newSettings: SystemSettings): SystemSettings => {
    const normalized: SystemSettings = {
      ...newSettings,
      annualLeaveAllocation: Math.max(14, Number(newSettings.annualLeaveAllocation) || 14),
      carryForwardMergeYears: newSettings.carryForwardMergeYears ?? 2
    };
    saveToStorage(KEYS.SETTINGS, normalized);
    ActivityService.logActivity({
      userName: 'Admin',
      userRole: 'admin',
      action: 'Updated Settings',
      details: `Annual allocation: ${normalized.annualLeaveAllocation} days, Merged remaining leave window: ${normalized.carryForwardMergeYears} years`,
      type: 'system'
    });
    return normalized;
  },

  resetDemoData: (): void => {
    saveToStorage(KEYS.EMPLOYEES, INITIAL_EMPLOYEES);
    saveToStorage(KEYS.LEAVE_BALANCES, INITIAL_LEAVE_BALANCES);
    saveToStorage(KEYS.LEAVE_REQUESTS, INITIAL_LEAVE_REQUESTS);
    saveToStorage(KEYS.ATTENDANCE, INITIAL_ATTENDANCE);
    saveToStorage(KEYS.DOCUMENTS, INITIAL_DOCUMENTS);
    saveToStorage(KEYS.SETTINGS, INITIAL_SETTINGS);
    saveToStorage(KEYS.ACTIVITY_LOGS, INITIAL_ACTIVITY_LOGS);
  }
};

// 3. EmployeeService
export const EmployeeService = {
  getEmployees: (): Employee[] => {
    const list = loadFromStorage<Employee[]>(KEYS.EMPLOYEES, INITIAL_EMPLOYEES);
    const balances = LeaveService.getAllBalances();

    // Dynamically sync leave taken/remaining
    return list.map(emp => {
      const bal = balances[emp.id];
      if (bal) {
        const totalTaken = bal.currentYearTaken + bal.carryForwardTaken;
        const totalRemaining = (bal.annualAllocation - bal.currentYearTaken) + (bal.carryForwardAllocation - bal.carryForwardTaken);
        return {
          ...emp,
          annualLeave: bal.annualAllocation,
          carryForwardLeave: bal.carryForwardAllocation,
          leaveTaken: totalTaken,
          leaveRemaining: totalRemaining
        };
      }
      return emp;
    });
  },

  getEmployeeById: (id: string): Employee | undefined => {
    const employees = EmployeeService.getEmployees();
    return employees.find(e => e.id === id);
  },

  updateEmployee: (updated: Employee): void => {
    const employees = EmployeeService.getEmployees();
    const index = employees.findIndex(e => e.id === updated.id);
    if (index !== -1) {
      employees[index] = updated;
      saveToStorage(KEYS.EMPLOYEES, employees);
    }
  },

  updateEmployeeDetails: (
    employeeId: string,
    updates: {
      name?: string;
      email?: string;
      phone?: string;
      llcName?: string;
      jobLocation?: string;
      area?: string;
      status?: 'Active' | 'On Leave' | 'Terminated';
      annualLeave: number;
      carryForwardLeave?: number;
    }
  ): { success: boolean; message: string; employee?: Employee } => {
    if (updates.annualLeave < 14) {
      return {
        success: false,
        message: 'Annual leave baseline is 14 days and cannot be set below 14.'
      };
    }

    const employees = EmployeeService.getEmployees();
    const idx = employees.findIndex(e => e.id === employeeId);
    if (idx === -1) {
      return { success: false, message: 'Employee not found.' };
    }

    const existing = employees[idx];
    const balances = LeaveService.getAllBalances();
    const bal = LeaveService.getBalanceByEmployeeId(employeeId);

    const newAnnual = Math.max(14, Math.floor(updates.annualLeave));
    const newCarryForward =
      updates.carryForwardLeave !== undefined
        ? Math.max(0, Math.floor(updates.carryForwardLeave))
        : bal.carryForwardAllocation;

    bal.annualAllocation = newAnnual;
    bal.carryForwardAllocation = newCarryForward;
    balances[employeeId] = bal;
    saveToStorage(KEYS.LEAVE_BALANCES, balances);

    const totalTaken = bal.currentYearTaken + bal.carryForwardTaken;
    const totalRemaining =
      Math.max(0, newAnnual - bal.currentYearTaken) +
      Math.max(0, newCarryForward - bal.carryForwardTaken);

    const updatedEmp: Employee = {
      ...existing,
      name: updates.name?.trim() || existing.name,
      email: updates.email?.trim() || existing.email,
      phone: updates.phone?.trim() || existing.phone,
      llcName: updates.llcName?.trim() || existing.llcName,
      jobLocation: updates.jobLocation?.trim() || existing.jobLocation,
      area: updates.area?.trim() || existing.area,
      status: updates.status || existing.status,
      annualLeave: newAnnual,
      carryForwardLeave: newCarryForward,
      leaveTaken: totalTaken,
      leaveRemaining: totalRemaining
    };

    employees[idx] = updatedEmp;
    saveToStorage(KEYS.EMPLOYEES, employees);

    ActivityService.logActivity({
      userName: 'Admin',
      userRole: 'admin',
      action: 'Updated Employee Details',
      details: `Updated ${updatedEmp.name} (${updatedEmp.id}) — Annual Leave set to ${newAnnual} days`,
      type: 'employee'
    });

    return {
      success: true,
      message: `${updatedEmp.name}'s details updated (Annual Leave: ${newAnnual} days).`,
      employee: updatedEmp
    };
  }
};

// 4. LeaveService
export const LeaveService = {
  getLeaveRequests: (): LeaveRequest[] => {
    const list = loadFromStorage<LeaveRequest[]>(KEYS.LEAVE_REQUESTS, INITIAL_LEAVE_REQUESTS);
    // Sanitize legacy half-day requests & legacy leave types in localStorage
    let modified = false;
    const sanitized = list.map(r => {
      let copy: any = { ...r };
      let rowChanged = false;

      if (copy.durationType === 'Half Day' || copy.halfDaySession) {
        copy.durationType = 'Full Day';
        if (copy.deductibleDays === 0.5) copy.deductibleDays = 1;
        delete copy.halfDaySession;
        rowChanged = true;
      }

      const rawType = String(copy.leaveType || '');
      if (rawType !== 'Annual' && rawType !== 'Unpaid') {
        copy.leaveType = rawType.toLowerCase().includes('unpaid') ? 'Unpaid' : 'Annual';
        rowChanged = true;
      }

      if (rowChanged) modified = true;
      return copy as LeaveRequest;
    });
    if (modified) {
      saveToStorage(KEYS.LEAVE_REQUESTS, sanitized);
    }
    return sanitized;
  },

  getAllBalances: (): Record<string, LeaveBalance> => {
    const balances = loadFromStorage<Record<string, LeaveBalance>>(KEYS.LEAVE_BALANCES, INITIAL_LEAVE_BALANCES);
    let modified = false;
    for (const k of Object.keys(balances)) {
      const b = balances[k];
      if (b.currentYearTaken % 1 !== 0) {
        b.currentYearTaken = Math.round(b.currentYearTaken);
        modified = true;
      }
      if (b.carryForwardTaken % 1 !== 0) {
        b.carryForwardTaken = Math.round(b.carryForwardTaken);
        modified = true;
      }
    }
    if (modified) {
      saveToStorage(KEYS.LEAVE_BALANCES, balances);
    }
    return balances;
  },

  getBalanceByEmployeeId: (employeeId: string): LeaveBalance => {
    const balances = LeaveService.getAllBalances();
    const settings = SettingsService.getSettings();

    if (balances[employeeId]) {
      return balances[employeeId];
    }

    // Default initialization if not found
    const newBalance: LeaveBalance = {
      employeeId,
      annualAllocation: settings.annualLeaveAllocation || 14,
      currentYearTaken: 0,
      carryForwardAllocation: 0,
      carryForwardTaken: 0
    };
    balances[employeeId] = newBalance;
    saveToStorage(KEYS.LEAVE_BALANCES, balances);
    return newBalance;
  },

  getCustomLlcNames: (): string[] => {
    return loadFromStorage<string[]>(KEYS.CUSTOM_LLC_NAMES, []);
  },

  getCustomReplacementNames: (): string[] => {
    return loadFromStorage<string[]>(KEYS.CUSTOM_REPLACEMENT_EMPLOYEES, []);
  },

  saveCustomCoverageOptions: (llcCoverages?: { llcName: string; replacementEmployees: { name: string }[] }[]): void => {
    if (!llcCoverages || llcCoverages.length === 0) return;

    const existingLlcs = LeaveService.getCustomLlcNames();
    const existingReps = LeaveService.getCustomReplacementNames();
    let llcsChanged = false;
    let repsChanged = false;

    llcCoverages.forEach(cov => {
      const cleanLlc = cov.llcName.trim();
      if (cleanLlc && !existingLlcs.some(x => x.toLowerCase() === cleanLlc.toLowerCase())) {
        existingLlcs.push(cleanLlc);
        llcsChanged = true;
      }
      cov.replacementEmployees.forEach(rep => {
        const cleanRep = rep.name.trim();
        if (cleanRep && !existingReps.some(x => x.toLowerCase() === cleanRep.toLowerCase())) {
          existingReps.push(cleanRep);
          repsChanged = true;
        }
      });
    });

    if (llcsChanged) saveToStorage(KEYS.CUSTOM_LLC_NAMES, existingLlcs);
    if (repsChanged) saveToStorage(KEYS.CUSTOM_REPLACEMENT_EMPLOYEES, existingReps);
  },

  createLeaveRequest: (newRequest: Omit<LeaveRequest, 'id' | 'status' | 'requestDate'>): LeaveRequest => {
    const requests = LeaveService.getLeaveRequests();
    const now = new Date();
    const id = `LR-${Date.now().toString().slice(-4)}`;
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const requestDate = `${y}-${m}-${d}`;

    const created: LeaveRequest = {
      ...newRequest,
      id,
      status: 'Pending',
      requestDate
    };

    requests.unshift(created);
    saveToStorage(KEYS.LEAVE_REQUESTS, requests);
    LeaveService.saveCustomCoverageOptions(created.llcCoverages);

    ActivityService.logActivity({
      userName: created.employeeName,
      userRole: 'employee',
      action: 'Applied for Leave',
      details: `${created.leaveType} (${created.deductibleDays} days) from ${created.startDate} to ${created.endDate}`,
      type: 'leave'
    });

    return created;
  },

  approveLeaveRequest: (requestId: string, reviewerName: string = 'Admin'): { success: boolean; message: string } => {
    const requests = LeaveService.getLeaveRequests();
    const reqIndex = requests.findIndex(r => r.id === requestId);
    if (reqIndex === -1) return { success: false, message: 'Leave request not found' };

    const req = requests[reqIndex];
    if (req.status !== 'Pending') {
      return { success: false, message: `Request is already ${req.status}` };
    }

    // Unpaid leave doesn't consume balance
    if (req.leaveType === 'Unpaid' || (req.leaveType as string) === 'Unpaid Leave') {
      req.status = 'Approved';
      req.reviewedBy = reviewerName;
      req.reviewDate = new Date().toISOString().split('T')[0];
      req.deductedFromCurrentYear = 0;
      req.deductedFromCarryForward = 0;
      requests[reqIndex] = req;
      saveToStorage(KEYS.LEAVE_REQUESTS, requests);
      AttendanceService.markLeaveAttendance(req.employeeId, req.employeeName, req.department, req.startDate, req.endDate, req.durationType);
      return { success: true, message: 'Unpaid leave approved successfully (no balance deduction).' };
    }

    // Deduct balance
    const balances = LeaveService.getAllBalances();
    const balance = LeaveService.getBalanceByEmployeeId(req.employeeId);

    const consumption = calculateDeductionConsumption(balance, req.deductibleDays);
    if (!consumption.isPossible) {
      return {
        success: false,
        message: 'Cannot approve: employee does not have sufficient total leave balance remaining.'
      };
    }

    // Apply deduction
    balance.currentYearTaken = consumption.newCurrentYearTaken;
    balance.carryForwardTaken = consumption.newCarryForwardTaken;
    balances[req.employeeId] = balance;
    saveToStorage(KEYS.LEAVE_BALANCES, balances);

    // Update request
    req.status = 'Approved';
    req.reviewedBy = reviewerName;
    req.reviewDate = new Date().toISOString().split('T')[0];
    req.deductedFromCurrentYear = consumption.fromCurrentYear;
    req.deductedFromCarryForward = consumption.fromCarryForward;
    requests[reqIndex] = req;
    saveToStorage(KEYS.LEAVE_REQUESTS, requests);

    // Update attendance table automatically
    AttendanceService.markLeaveAttendance(req.employeeId, req.employeeName, req.department, req.startDate, req.endDate, req.durationType);

    // Activity log
    ActivityService.logActivity({
      userName: reviewerName,
      userRole: 'admin',
      action: 'Approved Leave Request',
      details: `Approved ${req.deductibleDays} days for ${req.employeeName} (${consumption.fromCurrentYear} from Current Year, ${consumption.fromCarryForward} from Merged Balance)`,
      type: 'leave'
    });

    return {
      success: true,
      message: `Leave approved: Deducted ${consumption.fromCurrentYear} day(s) from Current-Year and ${consumption.fromCarryForward} day(s) from Merged Balance.`
    };
  },

  rejectLeaveRequest: (requestId: string, rejectionReason: string, reviewerName: string = 'Admin'): boolean => {
    const requests = LeaveService.getLeaveRequests();
    const reqIndex = requests.findIndex(r => r.id === requestId);
    if (reqIndex === -1) return false;

    const req = requests[reqIndex];
    req.status = 'Rejected';
    req.rejectionReason = rejectionReason || 'Request not approved by administrator.';
    req.reviewedBy = reviewerName;
    req.reviewDate = new Date().toISOString().split('T')[0];
    requests[reqIndex] = req;
    saveToStorage(KEYS.LEAVE_REQUESTS, requests);

    ActivityService.logActivity({
      userName: reviewerName,
      userRole: 'admin',
      action: 'Rejected Leave Request',
      details: `Rejected leave for ${req.employeeName}. Reason: ${req.rejectionReason}`,
      type: 'leave'
    });

    return true;
  },

  cancelLeaveRequest: (requestId: string): boolean => {
    const requests = LeaveService.getLeaveRequests();
    const reqIndex = requests.findIndex(r => r.id === requestId);
    if (reqIndex === -1) return false;

    const req = requests[reqIndex];
    if (req.status !== 'Pending') return false;

    req.status = 'Cancelled';
    requests[reqIndex] = req;
    saveToStorage(KEYS.LEAVE_REQUESTS, requests);

    ActivityService.logActivity({
      userName: req.employeeName,
      userRole: 'employee',
      action: 'Cancelled Leave Request',
      details: `Cancelled pending leave ${req.id}`,
      type: 'leave'
    });

    return true;
  },

  initiateCancelLeaveRequest: (
    requestId: string,
    employeeId: string,
    reason?: string
  ): { success: boolean; message: string } => {
    const requests = LeaveService.getLeaveRequests();
    const reqIndex = requests.findIndex(r => r.id === requestId && r.employeeId === employeeId);
    if (reqIndex === -1) {
      return { success: false, message: 'Leave request not found.' };
    }

    const req = requests[reqIndex];
    if (req.status !== 'Approved' && req.status !== 'Pending') {
      return { success: false, message: `Cannot cancel a request with status "${req.status}".` };
    }

    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayStr = `${y}-${m}-${d}`;

    if (todayStr < req.startDate || todayStr > req.endDate) {
      return {
        success: false,
        message: 'Same-day cancellation is only available on a date covered by the leave.'
      };
    }

    // Must be Present today
    const attendance = AttendanceService.getAttendance();
    const todayRecord = attendance.find(a => a.employeeId === employeeId && a.date === todayStr);
    const isPresentToday = todayRecord && (todayRecord.status === 'Present' || todayRecord.status === 'Late');
    if (!isPresentToday) {
      return {
        success: false,
        message: 'You must be marked Present today to initiate a same-day leave cancellation.'
      };
    }

    // Must be before or at 6:00 PM (18:00)
    const hours = now.getHours();
    const minutes = now.getMinutes();
    if (hours > 18 || (hours === 18 && minutes > 0)) {
      return {
        success: false,
        message: 'Same-day cancellation cutoff is 6:00 PM. Cancellation window has closed for today.'
      };
    }

    if (req.status === 'Pending') {
      req.status = 'Cancelled';
      req.cancellationReason = reason || 'Employee present on same day; cancelled before 6:00 PM';
      req.cancellationRequestedAt = `${todayStr} ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
      requests[reqIndex] = req;
      saveToStorage(KEYS.LEAVE_REQUESTS, requests);

      ActivityService.logActivity({
        userName: req.employeeName,
        userRole: 'employee',
        action: 'Cancelled Leave Request',
        details: `Cancelled same-day leave ${req.id} (Employee Present before 6:00 PM)`,
        type: 'leave'
      });

      return { success: true, message: `Pending leave ${req.id} has been cancelled.` };
    }

    // Approved leave -> transition to Cancellation Requested for Admin review & balance refund
    req.status = 'Cancellation Requested';
    req.cancellationReason = reason || 'Employee is present on leave day; requested cancellation before 6:00 PM';
    req.cancellationRequestedAt = `${todayStr} ${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    requests[reqIndex] = req;
    saveToStorage(KEYS.LEAVE_REQUESTS, requests);

    ActivityService.logActivity({
      userName: req.employeeName,
      userRole: 'employee',
      action: 'Initiated Leave Cancellation',
      details: `Initiated cancel leave request for ${req.id} while Present today before 6:00 PM`,
      type: 'leave'
    });

    return {
      success: true,
      message: `Cancellation request initiated for ${req.id}. Awaiting administrator approval to refund leave days.`
    };
  },

  approveCancellationRequest: (requestId: string, reviewerName: string = 'Admin'): { success: boolean; message: string } => {
    const requests = LeaveService.getLeaveRequests();
    const reqIndex = requests.findIndex(r => r.id === requestId);
    if (reqIndex === -1) return { success: false, message: 'Leave request not found.' };

    const req = requests[reqIndex];
    if (req.status !== 'Cancellation Requested') {
      return { success: false, message: 'Request does not have a pending cancellation.' };
    }

    // Refund deducted leave days if paid vacation
    if (req.leaveType !== 'Unpaid' && (req.leaveType as string) !== 'Unpaid Leave') {
      const balances = LeaveService.getAllBalances();
      const balance = LeaveService.getBalanceByEmployeeId(req.employeeId);
      const fromCurr = req.deductedFromCurrentYear ?? req.deductibleDays;
      const fromCF = req.deductedFromCarryForward ?? 0;

      balance.currentYearTaken = Math.max(0, balance.currentYearTaken - fromCurr);
      balance.carryForwardTaken = Math.max(0, balance.carryForwardTaken - fromCF);
      balances[req.employeeId] = balance;
      saveToStorage(KEYS.LEAVE_BALANCES, balances);
    }

    req.status = 'Cancelled';
    req.reviewedBy = reviewerName;
    req.reviewDate = new Date().toISOString().split('T')[0];
    requests[reqIndex] = req;
    saveToStorage(KEYS.LEAVE_REQUESTS, requests);

    // Clear auto-marked 'On Leave' records for this range without touching 'Present'/'Late'
    AttendanceService.clearLeaveAttendance(req.employeeId, req.startDate, req.endDate);

    ActivityService.logActivity({
      userName: reviewerName,
      userRole: 'admin',
      action: 'Approved Leave Cancellation',
      details: `Approved cancellation for ${req.employeeName} (${req.id}) and refunded balance`,
      type: 'leave'
    });

    return { success: true, message: `Leave cancellation approved for ${req.employeeName}; balance refunded.` };
  },

  rejectCancellationRequest: (requestId: string, reason: string, reviewerName: string = 'Admin'): boolean => {
    const requests = LeaveService.getLeaveRequests();
    const reqIndex = requests.findIndex(r => r.id === requestId);
    if (reqIndex === -1) return false;

    const req = requests[reqIndex];
    if (req.status !== 'Cancellation Requested') return false;

    req.status = 'Approved';
    req.rejectionReason = reason || 'Same-day cancellation request declined by administrator.';
    req.reviewedBy = reviewerName;
    req.reviewDate = new Date().toISOString().split('T')[0];
    requests[reqIndex] = req;
    saveToStorage(KEYS.LEAVE_REQUESTS, requests);

    ActivityService.logActivity({
      userName: reviewerName,
      userRole: 'admin',
      action: 'Declined Leave Cancellation',
      details: `Declined cancellation for ${req.employeeName} (${req.id})`,
      type: 'leave'
    });

    return true;
  }
};

// 5. AttendanceService
export const AttendanceService = {
  getAttendance: (): AttendanceRecord[] => {
    const list = loadFromStorage<AttendanceRecord[]>(KEYS.ATTENDANCE, INITIAL_ATTENDANCE);
    let modified = false;
    const sanitized = list.map(a => {
      const copy: any = { ...a };
      let changed = false;

      if (copy.status === 'Half Day') {
        copy.status = 'Present';
        if (copy.notes?.includes('half day')) copy.notes = undefined;
        changed = true;
      }

      if ('checkIn' in copy || 'checkOut' in copy || 'workingHours' in copy) {
        delete copy.checkIn;
        delete copy.checkOut;
        delete copy.workingHours;
        changed = true;
      }

      if (changed) modified = true;
      return copy as AttendanceRecord;
    });
    if (modified) {
      saveToStorage(KEYS.ATTENDANCE, sanitized);
    }
    return sanitized;
  },

  markLeaveAttendance: (
    employeeId: string,
    employeeName: string,
    department: string,
    startDateStr: string,
    endDateStr: string,
    durationType?: 'Full Day'
  ): void => {
    const attendance = AttendanceService.getAttendance();
    const start = parseLocalDate(startDateStr);
    const end = parseLocalDate(endDateStr);
    const settings = SettingsService.getSettings();

    const current = new Date(start);
    while (current <= end) {
      const dayOfWeek = current.getDay();
      // Skip weekly off days
      if (!settings.weeklyOffDays.includes(dayOfWeek)) {
        const dateStr = formatLocalDate(current);

        const existingIdx = attendance.findIndex(a => a.employeeId === employeeId && a.date === dateStr);
        // Do not overwrite if employee is already Present or Late on that day
        if (existingIdx !== -1 && (attendance[existingIdx].status === 'Present' || attendance[existingIdx].status === 'Late')) {
          current.setDate(current.getDate() + 1);
          continue;
        }

        const record: AttendanceRecord = {
          id: existingIdx !== -1 ? attendance[existingIdx].id : `ATT-${Date.now().toString().slice(-5)}`,
          employeeId,
          employeeName,
          department,
          date: dateStr,
          status: 'On Leave',
          notes: 'Approved Leave'
        };

        if (existingIdx !== -1) {
          attendance[existingIdx] = record;
        } else {
          attendance.unshift(record);
        }
      }
      current.setDate(current.getDate() + 1);
    }

    saveToStorage(KEYS.ATTENDANCE, attendance);
  },

  clearLeaveAttendance: (employeeId: string, startDateStr: string, endDateStr: string): void => {
    const attendance = AttendanceService.getAttendance();
    const filtered = attendance.filter(a => {
      if (a.employeeId !== employeeId) return true;
      if (a.date >= startDateStr && a.date <= endDateStr && a.status === 'On Leave') {
        return false;
      }
      return true;
    });
    saveToStorage(KEYS.ATTENDANCE, filtered);
  }
};

// 6. DocumentService
export const DocumentService = {
  getDocuments: (): DocumentItem[] => {
    return loadFromStorage<DocumentItem[]>(KEYS.DOCUMENTS, INITIAL_DOCUMENTS);
  },

  addDocument: (doc: Omit<DocumentItem, 'id' | 'uploadDate'>): DocumentItem => {
    const docs = DocumentService.getDocuments();
    const created: DocumentItem = {
      ...doc,
      id: `DOC-${Date.now().toString().slice(-4)}`,
      uploadDate: new Date().toISOString().split('T')[0]
    };
    docs.unshift(created);
    saveToStorage(KEYS.DOCUMENTS, docs);

    ActivityService.logActivity({
      userName: doc.employeeName,
      userRole: 'employee',
      action: 'Uploaded Document',
      details: `${doc.title} (${doc.fileName})`,
      type: 'document'
    });

    return created;
  },

  deleteDocument: (id: string): boolean => {
    const docs = DocumentService.getDocuments();
    const filtered = docs.filter(d => d.id !== id);
    if (filtered.length !== docs.length) {
      saveToStorage(KEYS.DOCUMENTS, filtered);
      return true;
    }
    return false;
  }
};

// 8. InvitationService
export const InvitationService = {
  getInvitations: (): EmployeeInvitation[] => {
    return loadFromStorage<EmployeeInvitation[]>(KEYS.INVITATIONS, [
      {
        id: 'INV-1001',
        name: 'Alex Rivera',
        email: 'alex.rivera@demo.com',
        llcName: 'Acme West LLC',
        jobLocation: 'California, US',
        role: 'employee',
        token: 'invite_alex_demo_token',
        status: 'Pending',
        invitedAt: '2026-11-13'
      }
    ]);
  },

  createInvitation: (inv: Omit<EmployeeInvitation, 'id' | 'token' | 'status' | 'invitedAt'>): EmployeeInvitation => {
    const invitations = InvitationService.getInvitations();
    const token = `inv_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const newInv: EmployeeInvitation = {
      ...inv,
      id: `INV-${Date.now().toString().slice(-4)}`,
      token,
      status: 'Pending',
      invitedAt: new Date().toISOString().split('T')[0]
    };
    invitations.unshift(newInv);
    saveToStorage(KEYS.INVITATIONS, invitations);

    ActivityService.logActivity({
      userName: 'Admin',
      userRole: 'admin',
      action: inv.role === 'admin' ? 'Invited Admin' : 'Invited Employee',
      details: `Sent ${inv.role} invitation to ${inv.name} (${inv.email})`,
      type: 'employee'
    });

    return newInv;
  },

  getInvitationByToken: (token: string): EmployeeInvitation | undefined => {
    const list = InvitationService.getInvitations();
    return list.find(i => i.token === token);
  },

  importInvitationIfMissing: (inv: EmployeeInvitation): void => {
    const list = InvitationService.getInvitations();
    if (!list.some(i => i.token === inv.token)) {
      list.unshift(inv);
      saveToStorage(KEYS.INVITATIONS, list);
    }
  },

  acceptInvitationAndRegister: (
    token: string,
    password: string,
    customData?: { phone?: string; area?: string; fallbackInvitation?: EmployeeInvitation }
  ): { success: boolean; employee?: Employee; role?: UserRole; email?: string; message: string } => {
    let invitations = InvitationService.getInvitations();
    let invIndex = invitations.findIndex(i => i.token === token);

    // If invitation is missing in this browser's LocalStorage, restore it from fallbackInvitation
    if (invIndex === -1 && customData?.fallbackInvitation) {
      invitations.unshift(customData.fallbackInvitation);
      saveToStorage(KEYS.INVITATIONS, invitations);
      invIndex = 0;
    }

    if (invIndex === -1) {
      return { success: false, message: 'Invalid or expired invitation link.' };
    }
    const inv = invitations[invIndex];
    if (inv.status === 'Registered') {
      return { success: false, message: 'This invitation has already been registered.' };
    }

    // Handle Admin invitation registration
    if (inv.role === 'admin') {
      AuthService.registerAdmin(inv.name, inv.email);
      AuthService.setCredential(inv.email, password);

      invitations[invIndex] = {
        ...inv,
        status: 'Registered',
        registeredAt: new Date().toISOString().split('T')[0]
      };
      saveToStorage(KEYS.INVITATIONS, invitations);

      ActivityService.logActivity({
        userName: inv.name,
        userRole: 'admin',
        action: 'Admin Account Registered',
        details: `${inv.name} (${inv.email}) registered admin account via invite link`,
        type: 'system'
      });

      return {
        success: true,
        role: 'admin',
        email: inv.email,
        message: 'Administrator registration complete! You can now log in.'
      };
    }

    // 1. Create employee
    const employees = EmployeeService.getEmployees();
    const settings = SettingsService.getSettings();
    const baselineLeave = Math.max(14, settings.annualLeaveAllocation || 14);
    const empId = `EMP${String(employees.length + 1).padStart(3, '0')}`;
    const newEmployee: Employee = {
      id: empId,
      name: inv.name,
      email: inv.email,
      avatar: `https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80`,
      department: 'Engineering',
      designation: 'Associate Specialist',
      joiningDate: new Date().toISOString().split('T')[0],
      phone: customData?.phone || '+1 (555) 000-0000',
      status: 'Active',
      annualLeave: baselineLeave,
      carryForwardLeave: 0,
      leaveTaken: 0,
      leaveRemaining: baselineLeave,
      attendancePercentage: 100,
      llcName: inv.llcName,
      jobLocation: inv.jobLocation,
      area: customData?.area || 'Headquarters'
    };

    employees.push(newEmployee);
    saveToStorage(KEYS.EMPLOYEES, employees);

    // 2. Initialize leave balance
    const balances = LeaveService.getAllBalances();
    balances[empId] = {
      employeeId: empId,
      annualAllocation: baselineLeave,
      currentYearTaken: 0,
      carryForwardAllocation: 0,
      carryForwardTaken: 0
    };
    saveToStorage(KEYS.LEAVE_BALANCES, balances);

    // 3. Save credentials
    AuthService.setCredential(inv.email, password);

    // 4. Update invitation status
    invitations[invIndex] = {
      ...inv,
      status: 'Registered',
      registeredAt: new Date().toISOString().split('T')[0]
    };
    saveToStorage(KEYS.INVITATIONS, invitations);

    ActivityService.logActivity({
      userName: inv.name,
      userRole: 'employee',
      action: 'Account Registered',
      details: `${inv.name} registered account via invite link`,
      type: 'employee'
    });

    return { success: true, employee: newEmployee, message: 'Registration complete! You can now log in.' };
  }
};

// 9. PasswordRequestService
export const PasswordRequestService = {
  getRequests: (): PasswordChangeRequest[] => {
    return loadFromStorage<PasswordChangeRequest[]>(KEYS.PASSWORD_REQUESTS, []);
  },

  createRequest: (employeeId: string, employeeName: string, email: string, reason?: string): PasswordChangeRequest => {
    const list = PasswordRequestService.getRequests();
    const newReq: PasswordChangeRequest = {
      id: `PR-${Date.now().toString().slice(-4)}`,
      employeeId,
      employeeName,
      email,
      reason: reason || 'Requested by employee',
      status: 'Pending',
      requestedAt: new Date().toISOString().split('T')[0]
    };
    list.unshift(newReq);
    saveToStorage(KEYS.PASSWORD_REQUESTS, list);

    ActivityService.logActivity({
      userName: employeeName,
      userRole: 'employee',
      action: 'Requested Password Reset',
      details: `${employeeName} submitted a password reset request`,
      type: 'system'
    });

    return newReq;
  },

  approveRequest: (requestId: string, tempPassword: string = 'Welcome@123'): boolean => {
    const list = PasswordRequestService.getRequests();
    const index = list.findIndex(r => r.id === requestId);
    if (index === -1) return false;

    const req = list[index];
    list[index] = {
      ...req,
      status: 'Approved',
      tempPassword,
      reviewedAt: new Date().toISOString().split('T')[0],
      reviewedBy: 'Admin'
    };
    saveToStorage(KEYS.PASSWORD_REQUESTS, list);

    // Update credential to temporary password
    AuthService.setCredential(req.email, tempPassword);

    ActivityService.logActivity({
      userName: 'Admin',
      userRole: 'admin',
      action: 'Approved Password Reset',
      details: `Generated temporary password for ${req.employeeName}`,
      type: 'system'
    });

    return true;
  },

  rejectRequest: (requestId: string): boolean => {
    const list = PasswordRequestService.getRequests();
    const index = list.findIndex(r => r.id === requestId);
    if (index === -1) return false;

    list[index] = {
      ...list[index],
      status: 'Rejected',
      reviewedAt: new Date().toISOString().split('T')[0],
      reviewedBy: 'Admin'
    };
    saveToStorage(KEYS.PASSWORD_REQUESTS, list);
    return true;
  }
};

// 10. ActivityService
export const ActivityService = {
  getActivityLogs: (): ActivityLog[] => {
    return loadFromStorage<ActivityLog[]>(KEYS.ACTIVITY_LOGS, INITIAL_ACTIVITY_LOGS);
  },

  logActivity: (log: Omit<ActivityLog, 'id' | 'timestamp'>): void => {
    const logs = ActivityService.getActivityLogs();
    const now = new Date();
    const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const newEntry: ActivityLog = {
      ...log,
      id: `ACT-${Date.now().toString().slice(-4)}`,
      timestamp
    };
    logs.unshift(newEntry);
    if (logs.length > 50) logs.pop(); // keep last 50
    saveToStorage(KEYS.ACTIVITY_LOGS, logs);
  }
};



