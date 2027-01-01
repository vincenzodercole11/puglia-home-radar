import React, { useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { RadarUserProfile, UserRole } from '../types';
import {
  canUserManageSystem,
  getSupabaseClient,
  getSupabaseConfig,
  pickAvatarColor,
  ROLE_META,
  saveSupabaseRuntimeConfig,
  startGoogleOAuthLogin,
  SUPABASE_RLS_SCHEMA_SQL,
} from '../utils/userAuth';

interface UserAuthModalProps {
  isOpen: boolean;
  profiles: RadarUserProfile[];
  activeProfile: RadarUserProfile;
  cloudUserEmail: string | null;
  isSyncingCloud: boolean;
  lastCloudSyncAt: string | null;
  onClose: () => void;
  onSwitchProfile: (profileId: string) => void;
  onCreateLocalProfile: (profile: RadarUserProfile) => void;
  onUpdateProfileRole: (profileId: string, role: UserRole, teamCode?: string) => void;
  onDeleteLocalProfile: (profileId: string) => void;
  onCloudSessionChanged: () => Promise<void>;
  onForceCloudSync: () => Promise<void>;
  onCloudLogout: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const UserAuthModal: React.FC<UserAuthModalProps> = ({
  isOpen,
  profiles,
  activeProfile,
  cloudUserEmail,
  isSyncingCloud,
  lastCloudSyncAt,
  onClose,
  onSwitchProfile,
  onCreateLocalProfile,
  onUpdateProfileRole,
  onDeleteLocalProfile,
  onCloudSessionChanged,
  onForceCloudSync,
  onCloudLogout,
  onNotify,
}) => {
  const [tab, setTab] = useState<'profiles' | 'cloud' | 'setup'>('profiles');

  // New local profile form
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('standard');
  const [newPin, setNewPin] = useState('');
  const [newTeamCode, setNewTeamCode] = useState('');

  // PIN verification prompt when switching into a PIN-protected profile
  const [pendingPinProfile, setPendingPinProfile] = useState<RadarUserProfile | null>(null);
  const [enteredPin, setEnteredPin] = useState('');

  // Cloud login states (Email+Password, 6-digit OTP for iOS PWA, Google OAuth with Android Deep Link)
  const [authMethod, setAuthMethod] = useState<'password' | 'otp'>('password');
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cloudDisplayName, setCloudDisplayName] = useState('');
  const [cloudRoleChoice, setCloudRoleChoice] = useState<UserRole>('standard');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Supabase Setup tab
  const existingSb = getSupabaseConfig();
  const [sbUrl, setSbUrl] = useState(existingSb?.url || '');
  const [sbAnonKey, setSbAnonKey] = useState(existingSb?.anonKey || '');
  const [copiedSql, setCopiedSql] = useState(false);

  if (!isOpen) return null;

  const isConfiguredCloud = Boolean(getSupabaseConfig());

  const handleSelectProfileClick = (prof: RadarUserProfile) => {
    if (prof.id === activeProfile.id) return;
    if (prof.pinCode && prof.pinCode.trim().length > 0) {
      setPendingPinProfile(prof);
      setEnteredPin('');
      return;
    }
    onSwitchProfile(prof.id);
  };

  const handleConfirmPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPinProfile) return;
    if (enteredPin.trim() === pendingPinProfile.pinCode) {
      const targetId = pendingPinProfile.id;
      setPendingPinProfile(null);
      setEnteredPin('');
      onSwitchProfile(targetId);
    } else {
      onNotify('❌ PIN errato per questo profilo.');
    }
  };

  const handleCreateProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) return;
    const created: RadarUserProfile = {
      id: `local_${Date.now()}`,
      displayName: cleanName,
      role: newRole,
      teamCode: newTeamCode.trim() || undefined,
      pinCode: newPin.trim() || undefined,
      isCloud: false,
      avatarColor: pickAvatarColor(profiles.length),
      createdAt: new Date().toISOString(),
    };
    onCreateLocalProfile(created);
    setNewName('');
    setNewPin('');
    setNewTeamCode('');
  };

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabaseClient();
    if (!sb) {
      setTab('setup');
      onNotify('Inserisci prima URL e Anon Key Supabase nella tab Config Cloud.');
      return;
    }
    setAuthLoading(true);
    try {
      if (isSignUp) {
        const { error } = await sb.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: cloudDisplayName.trim() || email.split('@')[0],
              role: cloudRoleChoice,
            },
          },
        });
        if (error) throw error;
        onNotify('✅ Account creato! Verifica eventuale email di conferma o accedi subito.');
      } else {
        const { error } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        onNotify('☁️ Accesso Cloud effettuato!');
      }
      await onCloudSessionChanged();
    } catch (err) {
      onNotify(`Errore login: ${err instanceof Error ? err.message : 'credenziali non valide'}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabaseClient();
    if (!sb) {
      setTab('setup');
      onNotify('Configura prima Supabase nella tab Config Cloud.');
      return;
    }
    setAuthLoading(true);
    try {
      const { error } = await sb.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: true },
      });
      if (error) throw error;
      setOtpSent(true);
      onNotify('📩 Codice OTP inviato via email! Inseriscilo qui sotto (compatibile iPhone PWA).');
    } catch (err) {
      onNotify(`Errore invio OTP: ${err instanceof Error ? err.message : 'riprova'}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtpCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabaseClient();
    if (!sb) return;
    setAuthLoading(true);
    try {
      const { error } = await sb.auth.verifyOtp({
        email: email.trim(),
        token: otpCode.trim(),
        type: 'email',
      });
      if (error) throw error;
      setOtpSent(false);
      setOtpCode('');
      onNotify('☁️ Login OTP completato e sincronizzato!');
      await onCloudSessionChanged();
    } catch (err) {
      onNotify(`Codice OTP non valido: ${err instanceof Error ? err.message : 'riprova'}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveSupabaseSetup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sbUrl.trim().startsWith('https://') || sbAnonKey.trim().length < 20) {
      onNotify('Inserisci un Project URL https://... valido e la chiave pubblica anon.');
      return;
    }
    saveSupabaseRuntimeConfig({ url: sbUrl.trim(), anonKey: sbAnonKey.trim() });
    onNotify('✅ Connessione Cloud Supabase salvata! Ora puoi effettuare il login multi-dispositivo.');
    setTab('cloud');
  };

  return (
    <div className="safe-app-shell fixed inset-0 z-[1350] flex items-center justify-center bg-slate-950/85 p-3 backdrop-blur-md">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm font-extrabold ${activeProfile.avatarColor}`}
            >
              {ROLE_META[activeProfile.role].icon}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-white">
                  Account, Login & Differenziazione Utenti
                </h2>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                    ROLE_META[activeProfile.role].badgeClass
                  }`}
                >
                  {ROLE_META[activeProfile.role].label}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Attivo: <strong className="text-slate-200">{activeProfile.displayName}</strong>
                {cloudUserEmail ? ` · ☁️ Sync Cloud (${cloudUserEmail})` : ' · Spazio isolato sul dispositivo'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-slate-800 bg-slate-950/60 p-2 text-xs">
          <button
            onClick={() => setTab('profiles')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 font-bold transition ${
              tab === 'profiles'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Profili & Ruoli ({profiles.length})
          </button>
          <button
            onClick={() => setTab('cloud')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 font-bold transition ${
              tab === 'cloud'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Cloud className="h-3.5 w-3.5" />
            Login Cloud {cloudUserEmail ? '✓' : ''}
          </button>
          <button
            onClick={() => setTab('setup')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 font-bold transition ${
              tab === 'setup'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Config & RLS
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* PIN Unlock Prompt Overlay */}
          {pendingPinProfile && (
            <form
              onSubmit={handleConfirmPin}
              className="rounded-2xl border border-amber-500/50 bg-amber-500/10 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-200">
                  🔒 Inserisci PIN per accedere a "{pendingPinProfile.displayName}"
                </span>
                <button
                  type="button"
                  onClick={() => setPendingPinProfile(null)}
                  className="text-slate-400 hover:text-white"
                >
                  Annulla
                </button>
              </div>
              <div className="mt-2.5 flex gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  autoFocus
                  value={enteredPin}
                  onChange={(e) => setEnteredPin(e.target.value)}
                  placeholder="PIN profilo..."
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-amber-500 px-4 py-2 font-extrabold text-slate-950 hover:bg-amber-400"
                >
                  Sblocca
                </button>
              </div>
            </form>
          )}

          {tab === 'profiles' && (
            <>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="mb-2 font-bold text-white">
                  Cambia Utente Attivo (Preferiti, CRM, Note e Telegram separati per utente)
                </div>
                <div className="space-y-2">
                  {profiles.map((prof) => {
                    const isCurrent = prof.id === activeProfile.id;
                    const rMeta = ROLE_META[prof.role];
                    return (
                      <div
                        key={prof.id}
                        onClick={() => handleSelectProfileClick(prof)}
                        className={`flex cursor-pointer flex-wrap items-center justify-between gap-2 rounded-xl border p-3 transition ${
                          isCurrent
                            ? 'border-amber-500 bg-amber-500/10'
                            : 'border-slate-800 bg-slate-900 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-extrabold ${prof.avatarColor}`}
                          >
                            {prof.displayName.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-white">{prof.displayName}</span>
                              {prof.pinCode && (
                                <span title="Protetto da PIN">
                                  <Lock className="h-3 w-3 text-amber-400" />
                                </span>
                              )}
                              {prof.isCloud && (
                                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                  ☁️ Cloud
                                </span>
                              )}
                              {isCurrent && (
                                <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                                  ATTIVO
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {rMeta.icon} {rMeta.label}
                              {prof.teamCode ? ` · Team: ${prof.teamCode}` : ''}
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canUserManageSystem(activeProfile.role) && (
                            <select
                              value={prof.role}
                              onChange={(e) =>
                                onUpdateProfileRole(prof.id, e.target.value as UserRole, prof.teamCode)
                              }
                              className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                              title="Modifica ruolo utente"
                            >
                              {(Object.keys(ROLE_META) as UserRole[]).map((rKey) => (
                                <option key={rKey} value={rKey}>
                                  {ROLE_META[rKey].icon} {ROLE_META[rKey].short}
                                </option>
                              ))}
                            </select>
                          )}
                          {prof.id !== 'default' && !prof.isCloud && canUserManageSystem(activeProfile.role) && (
                            <button
                              type="button"
                              onClick={() => onDeleteLocalProfile(prof.id)}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300"
                              title="Elimina profilo"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Role Explanation Box */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                <div className="mb-1.5 font-bold text-slate-200">
                  Permessi del ruolo attivo ({ROLE_META[activeProfile.role].icon}{' '}
                  {ROLE_META[activeProfile.role].label}):
                </div>
                <p className="text-[11px] text-slate-400">{ROLE_META[activeProfile.role].desc}</p>
              </div>

              {/* Create New Profile */}
              <form
                onSubmit={handleCreateProfile}
                className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/90 p-4"
              >
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <UserPlus className="h-4 w-4" />
                  Crea Nuovo Profilo Utente (Locale o Famiglia/Ospite)
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Nome utente (es. Marco, Partner, Agente...)"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                  />
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                  >
                    {(Object.keys(ROLE_META) as UserRole[]).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r].icon} {ROLE_META[r].label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={8}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="PIN sblocco opzionale (es. 1234)"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newTeamCode}
                    onChange={(e) => setNewTeamCode(e.target.value)}
                    placeholder="Codice Team condiviso opz. (es. CASA27)"
                    className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 py-2.5 font-extrabold text-slate-950 hover:bg-amber-400"
                >
                  <UserPlus className="h-4 w-4" />
                  Aggiungi e Attiva Utente
                </button>
              </form>
            </>
          )}

          {tab === 'cloud' && (
            <div className="space-y-4">
              {isConfiguredCloud ? (
                <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-[11px] text-emerald-200">
                  <span>
                    ✅ <strong>Supabase Cloud Attivo</strong> (<code>snnivmxqcwdchwrsvxtr</code> · EU Frankfurt · RLS ON)
                  </span>
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    LIVE
                  </span>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-amber-200">
                  <div className="font-bold">⚡ Cloud Supabase non ancora collegato</div>
                  <p className="mt-1 text-[11px] text-amber-100/80">
                    Incolla URL e Publishable Key nella tab{' '}
                    <button
                      type="button"
                      onClick={() => setTab('setup')}
                      className="font-extrabold underline"
                    >
                      Config & RLS
                    </button>
                    .
                  </p>
                </div>
              )}

              {cloudUserEmail ? (
                <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-emerald-300">
                        ☁️ Sessione Cloud Attiva & Protetta da RLS
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-white">{cloudUserEmail}</div>
                      {lastCloudSyncAt && (
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          Ultimo sync cloud: {lastCloudSyncAt}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isSyncingCloud}
                        onClick={onForceCloudSync}
                        className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isSyncingCloud ? 'animate-spin' : ''}`} />
                        Sincronizza Ora
                      </button>
                      <button
                        type="button"
                        onClick={onCloudLogout}
                        className="flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 font-bold text-rose-200 hover:bg-rose-500/25"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Esci
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/90 p-4">
                  {/* Method Switcher: Password vs 6-Digit Email OTP (iOS PWA safe) */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900 p-1">
                    <button
                      type="button"
                      onClick={() => setAuthMethod('password')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg py-2 font-bold ${
                        authMethod === 'password'
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                      Email + Password
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthMethod('otp')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg py-2 font-bold ${
                        authMethod === 'otp'
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Mail className="h-3.5 w-3.5 text-emerald-400" />
                      Codice OTP 6 Cifre (iOS PWA)
                    </button>
                  </div>

                  {authMethod === 'password' ? (
                    <form onSubmit={handleEmailPasswordSubmit} className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">
                          {isSignUp ? 'Crea Nuovo Account Cloud' : 'Accedi al tuo Account Cloud'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsSignUp((v) => !v)}
                          className="text-[11px] font-bold text-amber-300 hover:underline"
                        >
                          {isSignUp ? 'Hai già un account? Accedi' : 'Nuovo utente? Registrati'}
                        </button>
                      </div>

                      {isSignUp && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            required
                            value={cloudDisplayName}
                            onChange={(e) => setCloudDisplayName(e.target.value)}
                            placeholder="Il tuo nome"
                            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                          />
                          <select
                            value={cloudRoleChoice}
                            onChange={(e) => setCloudRoleChoice(e.target.value as UserRole)}
                            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                          >
                            <option value="standard">🏠 Acquirente Personale</option>
                            <option value="partner">🤝 Partner / Famiglia</option>
                            <option value="admin">👑 Admin</option>
                            <option value="viewer">👁️ Ospite (Sola Lettura)</option>
                          </select>
                        </div>
                      )}

                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email..."
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password (min. 6 caratteri)..."
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                      />

                      <button
                        type="submit"
                        disabled={authLoading}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <LogIn className="h-4 w-4" />
                        {authLoading
                          ? 'Attendere...'
                          : isSignUp
                          ? 'Registrati & Sincronizza'
                          : 'Accedi & Sincronizza'}
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-2.5">
                      <p className="text-[11px] text-slate-400">
                        Ideale su <strong>iPhone PWA in Home Screen</strong>: ricevi un codice a 6 cifre via email e lo inserisci direttamente qui senza uscire dall’app.
                      </p>
                      <form onSubmit={handleSendEmailOtp} className="flex gap-2">
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="La tua email..."
                          className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={authLoading}
                          className="rounded-xl bg-sky-500 px-3.5 py-2 font-extrabold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                        >
                          Invia Codice
                        </button>
                      </form>

                      {otpSent && (
                        <form onSubmit={handleVerifyOtpCode} className="flex gap-2 pt-1">
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            maxLength={8}
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            placeholder="Codice a 6 cifre..."
                            className="flex-1 rounded-xl border border-emerald-500 bg-slate-900 px-3 py-2 font-mono text-sm tracking-widest text-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={authLoading}
                            className="rounded-xl bg-emerald-500 px-4 py-2 font-extrabold text-slate-950 hover:bg-emerald-400"
                          >
                            Verifica OTP
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  <div className="relative py-1 text-center">
                    <span className="bg-slate-950 px-2 text-[10px] uppercase tracking-wider text-slate-500">
                      oppure OAuth Mobile Deep-Link
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      const res = await startGoogleOAuthLogin();
                      if (res.error) onNotify(res.error);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 py-2.5 font-bold text-white hover:bg-slate-800"
                  >
                    <span>🌐 Continua con Google (Deep Link APK & Web)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'setup' && (
            <div className="space-y-4">
              <form
                onSubmit={handleSaveSupabaseSetup}
                className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/90 p-4"
              >
                <div className="font-bold text-sky-300">
                  1. Connessione Cloud Supabase (Gratuito · Multi-Device & RLS)
                </div>
                <p className="text-[11px] text-slate-400">
                  Incolla <code>Project URL</code> e <code>anon public key</code> del tuo progetto Supabase (oppure salvali come GitHub Secrets <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code>).
                </p>
                <input
                  type="url"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                  placeholder="https://xyzcompany.supabase.co"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:border-sky-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={sbAnonKey}
                  onChange={(e) => setSbAnonKey(e.target.value)}
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9... (anon public key)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-[11px] text-white focus:border-sky-500 focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-sky-500 py-2 font-extrabold text-slate-950 hover:bg-sky-400"
                  >
                    Salva Connessione Cloud
                  </button>
                  {isConfiguredCloud && (
                    <button
                      type="button"
                      onClick={() => {
                        saveSupabaseRuntimeConfig(null);
                        setSbUrl('');
                        setSbAnonKey('');
                        onNotify('Configurazione Supabase locale rimossa.');
                      }}
                      className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-slate-300 hover:text-white"
                    >
                      Scollega
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/90 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-300">
                    2. Tabella PostgreSQL & Policy Row-Level Security (RLS)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(SUPABASE_RLS_SCHEMA_SQL);
                      setCopiedSql(true);
                      setTimeout(() => setCopiedSql(false), 2500);
                      onNotify('📋 SQL Schema + Policy RLS copiati negli appunti!');
                    }}
                    className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                  >
                    {copiedSql ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedSql ? 'Copiato!' : 'Copia SQL'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  Esegui questo script una sola volta nel <em>SQL Editor</em> di Supabase ( e per OAuth Android aggiungi <code>pugliaradar://auth/callback</code> in <em>Authentication → URL Configuration → Redirect URLs</em>):
                </p>
                <pre className="max-h-44 overflow-auto rounded-xl border border-slate-800 bg-slate-900 p-3 font-mono text-[10px] text-slate-300">
                  {SUPABASE_RLS_SCHEMA_SQL}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
