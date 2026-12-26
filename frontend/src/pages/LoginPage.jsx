import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Phone, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { AdityaLogoPlaceholder } from '../components/AdityaLogoPlaceholder';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { api, wakeBackend } from '../api/client';
import { ROLE_HOME, useAuth } from '../context/AuthContext';

const IS_DEV = import.meta.env.DEV;

const DEMO_ACCOUNTS = IS_DEV
  ? [
      { role: 'Bus Supervisor', email: 'supervisor@adityauniversity.edu', pass: 'Supervisor@123', desc: 'Central Control, live fleet map & replacements' },
      { role: 'Student', email: 'student@adityauniversity.edu', pass: 'Student@123', desc: 'QR pass, my bus, seat allocation & SOS' },
      { role: 'Driver', email: 'driver@adityauniversity.edu', pass: 'Driver@123', desc: 'QR scanner, occupancy 41/50 & GPS sharing' },
      { role: 'College Management', email: 'management@adityauniversity.edu', pass: 'Manage@123', desc: 'Read-only analytics & fleet performance' },
    ]
  : [];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [backendDemoMode, setBackendDemoMode] = useState(null);
  const [serverWaking, setServerWaking] = useState(false);

  // Pre-warm sleeping free-tier backend while user types credentials
  useEffect(() => {
    let active = true;
    const hintTimer = setTimeout(() => {
      if (active) setServerWaking(true);
    }, 2500);
    wakeBackend(60000).finally(() => {
      clearTimeout(hintTimer);
      if (active) setServerWaking(false);
    });
    return () => {
      active = false;
      clearTimeout(hintTimer);
    };
  }, []);

  useEffect(() => {
    if (!IS_DEV) return;
    let active = true;
    api
      .get('/api/public/info')
      .then((info) => {
        if (active) setBackendDemoMode(Boolean(info?.demo_mode));
      })
      .catch(() => {
        if (active) setBackendDemoMode(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      navigate(ROLE_HOME[user.role] || '/');
    } catch (err) {
      setError(err.message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F4EE] grid lg:grid-cols-12">
      <div className="hidden lg:flex lg:col-span-5 bg-[#344638] text-[#FFFDF8] p-10 xl:p-12 flex-col justify-between border-r border-[#29382C]">
        <div className="space-y-8">
          <div className="flex flex-wrap items-center gap-4">
            <BrandLogo variant="light" showTagline />
          </div>
          <div>
            <AdityaLogoPlaceholder variant="light" />
          </div>
          <div className="border-t border-[#4B5F50] pt-7">
            <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E5D5AE]">
              Intelligent Campus Mobility Initiative
            </div>
            <h1 className="font-serif text-[34px] leading-[1.15] font-semibold mt-2.5 text-[#FFFDF8]">
              Aditya University Fleet &amp; Student Mobility Platform
            </h1>
            <p className="text-[14px] leading-relaxed text-[#D8DFD5] mt-4 max-w-md">
              Integrating opaque QR identity verification, transactional seat occupancy, smart alternative bus allocation, and live supervisor command oversight.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 max-w-md">
            <div className="p-3.5 rounded-[6px] bg-[#2D3D31] border border-[#455A4A]">
              <div className="font-mono text-[18px] font-semibold text-[#E5D5AE]">QR + Seat</div>
              <div className="text-[11.5px] text-[#D8DFD5] mt-0.5">Live occupancy &amp; auto reallocation</div>
            </div>
            <div className="p-3.5 rounded-[6px] bg-[#2D3D31] border border-[#455A4A]">
              <div className="font-mono text-[18px] font-semibold text-[#E5D5AE]">GPS + Geo</div>
              <div className="text-[11.5px] text-[#D8DFD5] mt-0.5">Unexpected stop &amp; deviation alerts</div>
            </div>
          </div>
        </div>

        <div className="border-t border-[#4B5F50] pt-5 space-y-2 text-[12px] text-[#CFD8CE]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#B59A61] shrink-0" />
            <span>Role-verified JWT access across Student, Driver, Supervisor &amp; Management</span>
          </div>
          <div className="flex items-center gap-2 font-mono">
            <Phone className="w-3.5 h-3.5 text-[#B59A61] shrink-0" />
            <span>Control Desk: +91 884 238 1100 · Emergency: +91 884 238 1199</span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-[490px]">
          <div className="lg:hidden mb-6 flex flex-col items-start gap-3">
            <BrandLogo showTagline />
            <AdityaLogoPlaceholder />
          </div>

          <div className="bg-[#FFFDF8] border border-[#DEDCD3] rounded-[8px] shadow-[0_2px_8px_rgba(37,41,35,0.05)] p-7 sm:p-8">
            <h2 className="font-serif text-[26px] font-semibold text-[#252923]">Sign in to CampusRide</h2>
            <p className="text-[13.5px] text-[#777C75] mt-1 mb-6">
              Access your authorised Aditya University transportation portal.
            </p>

            {serverWaking && !error && (
              <div className="mb-5 px-3.5 py-2.5 rounded-[6px] bg-[#F4EFE1] border border-[#DFD2B0] text-[12.5px] text-[#6E5727]">
                Starting CampusRide server… first load after inactivity may take ~30 seconds.
              </div>
            )}

            {error && (
              <div className="mb-5 px-3.5 py-2.5 rounded-[6px] bg-[#FBF3F3] border border-[#DFC0C0] text-[13px] text-[#8C3737]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Input label="University Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              <Input label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              <Button type="submit" size="lg" className="w-full" loading={submitting}>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>

            {IS_DEV && backendDemoMode === true && (
              <div className="mt-7 pt-6 border-t border-[#EAE8E0]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] uppercase tracking-[0.06em] font-semibold text-[#777C75]">
                    Development Demo Accounts
                  </span>
                  <span className="text-[10.5px] px-1.5 py-0.5 rounded-[4px] bg-[#F4EFE1] border border-[#DFD2B0] text-[#7F6836] font-medium">
                    Dev Mode Only
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acct) => {
                    const sel = email === acct.email;
                    return (
                      <button
                        key={acct.email}
                        type="button"
                        onClick={() => { setEmail(acct.email); setPassword(acct.pass); setError(''); }}
                        className={`text-left p-2.5 rounded-[6px] border transition-colors ${sel ? 'bg-[#E5EAE1] border-[#344638]' : 'bg-[#FAF8F2] border-[#DEDCD3] hover:border-[#B4B1A5]'}`}
                      >
                        <div className="text-[12.5px] font-semibold text-[#252923]">{acct.role}</div>
                        <div className="font-mono text-[10.5px] text-[#344638] truncate mt-0.5">{acct.email}</div>
                        <div className="text-[11px] text-[#777C75] mt-0.5 line-clamp-1">{acct.desc}</div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#777C75] mt-3">
                  Demo driver for <strong>FULL bus (50/50)</strong> scenario: <span className="font-mono text-[#344638]">ramesh.g@adityauniversity.edu</span> / <span className="font-mono">Driver@123</span>.
                </p>
              </div>
            )}

            {IS_DEV && backendDemoMode === false && (
              <div className="mt-7 pt-5 border-t border-[#EAE8E0] text-[11.5px] text-[#777C75] leading-relaxed">
                <div className="font-semibold text-[#252923] mb-1">Local Seed Quick-Login Disabled</div>
                <p>
                  This backend is running with <span className="font-mono">DEMO_MODE=false</span> (e.g. isolated Neon <span className="font-mono">demo</span> branch). Enter your account email and password from <span className="font-mono text-[#344638]">backend/.env.demo-credentials.local</span> or <span className="font-mono text-[#344638]">backend/.env.supervisor.local</span>.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
