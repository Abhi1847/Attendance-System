import React, { useEffect, useState } from 'react';
import { Monitor, Smartphone, ShieldAlert, Sparkles } from 'lucide-react';

const isMobilePhoneDevice = (): boolean => {
  if (typeof window === 'undefined') return false;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isPhoneUA = /Android.*Mobile|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isSmallViewport = window.innerWidth < 768;
  return isPhoneUA || isSmallViewport;
};

export const MobileRestrictionGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isMobile, setIsMobile] = useState<boolean>(isMobilePhoneDevice);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(isMobilePhoneDevice());
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (isMobile) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-950 to-blue-950 flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-2xl border border-slate-100/10 space-y-5">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 shadow-lg shadow-blue-500/30 mx-auto">
            <Sparkles className="w-7 h-7 text-white" />
          </div>

          <div className="flex items-center justify-center space-x-3">
            <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200">
              <Smartphone className="w-6 h-6" />
            </div>
            <span className="text-gray-300 font-bold text-lg">/</span>
            <div className="p-3 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <Monitor className="w-6 h-6" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Mobile Access Restricted</span>
            </div>
            <h1 className="text-xl font-extrabold text-gray-900 tracking-tight">
              Desktop or Laptop Required
            </h1>
            <p className="text-xs text-gray-600 leading-relaxed">
              AttendFlow cannot be accessed on mobile phones. Please sign in from a desktop or laptop browser to manage attendance, leave applications, and approvals.
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100 text-[11px] text-gray-500 font-medium">
            Authorized access requires a desktop or tablet-sized screen (768px or wider).
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
