import React, { createContext, useContext, useState, useEffect } from 'react';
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
  UserRole
} from '../types';
import {
  EmployeeService,
  LeaveService,
  AttendanceService,
  DocumentService,
  SettingsService,
  ActivityService,
  InvitationService,
  PasswordRequestService
} from '../services/mock/storageService';

interface AppDataContextType {
  employees: Employee[];
  leaveBalances: Record<string, LeaveBalance>;
  leaveRequests: LeaveRequest[];
  attendance: AttendanceRecord[];
  documents: DocumentItem[];
  settings: SystemSettings;
  activityLogs: ActivityLog[];
  invitations: EmployeeInvitation[];
  passwordRequests: PasswordChangeRequest[];
  customLlcNames: string[];
  customReplacementNames: string[];
  refreshData: () => void;
  updateSettings: (newSettings: SystemSettings) => void;
  resetDemoData: () => void;
  approveLeave: (requestId: string, reviewerName?: string) => { success: boolean; message: string };
  rejectLeave: (requestId: string, reason: string, reviewerName?: string) => boolean;
  cancelLeave: (requestId: string) => boolean;
  initiateCancelLeave: (requestId: string, employeeId: string, reason?: string) => { success: boolean; message: string };
  approveLeaveCancellation: (requestId: string, reviewerName?: string) => { success: boolean; message: string };
  rejectLeaveCancellation: (requestId: string, reason: string, reviewerName?: string) => boolean;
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
  ) => { success: boolean; message: string; employee?: Employee };
  createLeaveRequest: (req: Omit<LeaveRequest, 'id' | 'status' | 'requestDate'>) => LeaveRequest;
  addDocument: (doc: Omit<DocumentItem, 'id' | 'uploadDate'>) => DocumentItem;
  deleteDocument: (id: string) => boolean;
  getEmployeeBalance: (empId: string) => LeaveBalance;
  inviteEmployee: (inv: Omit<EmployeeInvitation, 'id' | 'token' | 'status' | 'invitedAt'>) => EmployeeInvitation;
  acceptInvitationAndRegister: (token: string, password: string, customData?: { phone?: string; area?: string; fallbackInvitation?: EmployeeInvitation }) => { success: boolean; employee?: Employee; role?: UserRole; email?: string; message: string };
  importInvitationIfMissing: (inv: EmployeeInvitation) => void;
  requestPasswordChange: (employeeId: string, employeeName: string, email: string, reason?: string) => PasswordChangeRequest;
  approvePasswordChange: (requestId: string, tempPassword?: string) => boolean;
  rejectPasswordChange: (requestId: string) => boolean;
}

const AppDataContext = createContext<AppDataContextType | undefined>(undefined);

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [employees, setEmployees] = useState<Employee[]>(() => EmployeeService.getEmployees());
  const [leaveBalances, setLeaveBalances] = useState<Record<string, LeaveBalance>>(() => LeaveService.getAllBalances());
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(() => LeaveService.getLeaveRequests());
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() => AttendanceService.getAttendance());
  const [documents, setDocuments] = useState<DocumentItem[]>(() => DocumentService.getDocuments());
  const [settings, setSettings] = useState<SystemSettings>(() => SettingsService.getSettings());
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(() => ActivityService.getActivityLogs());
  const [invitations, setInvitations] = useState<EmployeeInvitation[]>(() => InvitationService.getInvitations());
  const [passwordRequests, setPasswordRequests] = useState<PasswordChangeRequest[]>(() => PasswordRequestService.getRequests());
  const [customLlcNames, setCustomLlcNames] = useState<string[]>(() => LeaveService.getCustomLlcNames());
  const [customReplacementNames, setCustomReplacementNames] = useState<string[]>(() => LeaveService.getCustomReplacementNames());

  const loadAll = () => {
    setEmployees(EmployeeService.getEmployees());
    setLeaveBalances(LeaveService.getAllBalances());
    setLeaveRequests(LeaveService.getLeaveRequests());
    setAttendance(AttendanceService.getAttendance());
    setDocuments(DocumentService.getDocuments());
    setSettings(SettingsService.getSettings());
    setActivityLogs(ActivityService.getActivityLogs());
    setInvitations(InvitationService.getInvitations());
    setPasswordRequests(PasswordRequestService.getRequests());
    setCustomLlcNames(LeaveService.getCustomLlcNames());
    setCustomReplacementNames(LeaveService.getCustomReplacementNames());
  };

  useEffect(() => {
    loadAll();
  }, []);

  const refreshData = () => {
    loadAll();
  };

  const updateSettings = (newSettings: SystemSettings) => {
    SettingsService.updateSettings(newSettings);
    setSettings(newSettings);
  };

  const resetDemoData = () => {
    SettingsService.resetDemoData();
    loadAll();
  };

  const approveLeave = (requestId: string, reviewerName: string = 'Admin') => {
    const res = LeaveService.approveLeaveRequest(requestId, reviewerName);
    loadAll();
    return res;
  };

  const rejectLeave = (requestId: string, reason: string, reviewerName: string = 'Admin') => {
    const res = LeaveService.rejectLeaveRequest(requestId, reason, reviewerName);
    loadAll();
    return res;
  };

  const cancelLeave = (requestId: string) => {
    const res = LeaveService.cancelLeaveRequest(requestId);
    loadAll();
    return res;
  };

  const initiateCancelLeave = (requestId: string, employeeId: string, reason?: string) => {
    const res = LeaveService.initiateCancelLeaveRequest(requestId, employeeId, reason);
    loadAll();
    return res;
  };

  const approveLeaveCancellation = (requestId: string, reviewerName: string = 'Admin') => {
    const res = LeaveService.approveCancellationRequest(requestId, reviewerName);
    loadAll();
    return res;
  };

  const rejectLeaveCancellation = (requestId: string, reason: string, reviewerName: string = 'Admin') => {
    const res = LeaveService.rejectCancellationRequest(requestId, reason, reviewerName);
    loadAll();
    return res;
  };

  const updateEmployeeDetails = (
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
  ) => {
    const res = EmployeeService.updateEmployeeDetails(employeeId, updates);
    loadAll();
    return res;
  };

  const createLeaveRequest = (req: Omit<LeaveRequest, 'id' | 'status' | 'requestDate'>) => {
    const created = LeaveService.createLeaveRequest(req);
    loadAll();
    return created;
  };

  const addDocument = (doc: Omit<DocumentItem, 'id' | 'uploadDate'>) => {
    const created = DocumentService.addDocument(doc);
    loadAll();
    return created;
  };

  const deleteDocument = (id: string) => {
    const ok = DocumentService.deleteDocument(id);
    loadAll();
    return ok;
  };

  const getEmployeeBalance = (empId: string): LeaveBalance => {
    return LeaveService.getBalanceByEmployeeId(empId);
  };

  const inviteEmployee = (inv: Omit<EmployeeInvitation, 'id' | 'token' | 'status' | 'invitedAt'>) => {
    const created = InvitationService.createInvitation(inv);
    loadAll();
    return created;
  };

  const acceptInvitationAndRegister = (
    token: string,
    password: string,
    customData?: { phone?: string; area?: string; fallbackInvitation?: EmployeeInvitation }
  ) => {
    const res = InvitationService.acceptInvitationAndRegister(token, password, customData);
    loadAll();
    return res;
  };

  const importInvitationIfMissing = (inv: EmployeeInvitation) => {
    InvitationService.importInvitationIfMissing(inv);
    loadAll();
  };

  const requestPasswordChange = (
    employeeId: string,
    employeeName: string,
    email: string,
    reason?: string
  ) => {
    const req = PasswordRequestService.createRequest(employeeId, employeeName, email, reason);
    loadAll();
    return req;
  };

  const approvePasswordChange = (requestId: string, tempPassword?: string) => {
    const ok = PasswordRequestService.approveRequest(requestId, tempPassword);
    loadAll();
    return ok;
  };

  const rejectPasswordChange = (requestId: string) => {
    const ok = PasswordRequestService.rejectRequest(requestId);
    loadAll();
    return ok;
  };

  return (
    <AppDataContext.Provider
      value={{
        employees,
        leaveBalances,
        leaveRequests,
        attendance,
        documents,
        settings,
        activityLogs,
        invitations,
        passwordRequests,
        customLlcNames,
        customReplacementNames,
        refreshData,
        updateSettings,
        resetDemoData,
        approveLeave,
        rejectLeave,
        cancelLeave,
        initiateCancelLeave,
        approveLeaveCancellation,
        rejectLeaveCancellation,
        updateEmployeeDetails,
        createLeaveRequest,
        addDocument,
        deleteDocument,
        getEmployeeBalance,
        inviteEmployee,
        acceptInvitationAndRegister,
        importInvitationIfMissing,
        requestPasswordChange,
        approvePasswordChange,
        rejectPasswordChange
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
};

export const useAppData = () => {
  const context = useContext(AppDataContext);
  if (!context) {
    throw new Error('useAppData must be used within an AppDataProvider');
  }
  return context;
};

