import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Flame,
  History,
  LogIn,
  LogOut,
  QrCode,
  Shield,
  Users,
} from 'lucide-react';
import { AdminPasscodeModal } from './components/AdminPasscodeModal';
import { AdminView } from './components/AdminView';
import { LoginScreen, SignupScreen } from './components/AuthGate';
import { DamageBetView } from './components/DamageBetView';
import { DraftWorkspace } from './components/DraftWorkspace';
import { MatchHistoryView } from './components/MatchHistoryView';
import { OwnProfilePopover } from './components/OwnProfilePopover';
import { PlayerDetailModal } from './components/PlayerDetailModal';
import { PlayerStatsView } from './components/PlayerStatsView';
import { ShareQrModal } from './components/ShareQrModal';
import { SidebarAdRail } from './components/SidebarAdRail';
import { useAramStore } from './hooks/useAramStore';
import { SharedTab } from './types/aram';
import { formatPlayerDisplayName } from './utils/grades';

type ActiveTab = SharedTab | 'admin';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('draft');
  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [passcodeModalOpen, setPasscodeModalOpen] = useState(false);
  const [shareQrOpen, setShareQrOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const {
    authUser,
    authReady,
    playersLoaded,
    currentPlayerProfile,
    isAdmin,
    adminMode,
    setAdminMode,
    adminUnlocked,
    adminPasscodeConfigured,
    isAdminActive,
    admins,
    state,
    playerMap,
    statsMap,
    todayStatsMap,
    team1Players,
    team2Players,
    participantPlayers,
    waitlistPlayers,
    excludedPlayers,
    onlinePlayerIds,
    authFormLoading,
    authFormError,
    loginWithGoogle,
    signupWithIdPassword,
    loginWithIdPassword,
    logout,
    verifyAndUnlockAdmin,
    setupAndUnlockAdmin,
    lockAdminMode,
    registerMemberProfile,
    updateOwnProfile,
    setFormat,
    addPlayer,
    updatePlayer,
    deletePlayer,
    assignToTeam,
    unassignPlayer,
    moveToWaitlist,
    returnToParticipants,
    excludeFromWaitlist,
    assignCaptain,
    clearCaptain,
    setDraftMode,
    confirmDraftModeSelection,
    submitRpsChoice,
    cancelPendingPick,
    confirmDraftTurn,
    swapTeams,
    clearTeams,
    startActiveMatch,
    recordSetWinner,
    updateDepositStatus,
    setMainStake,
    setActiveOverlay,
    addSideBet,
    toggleSideBetAcceptor,
    toggleSelectSideBetAcceptor,
    deleteSideBet,
    startNextMatch,
    deleteMatch,
    clearAllMatches,
    resetPlayerStats,
    resetAllStats,
    grantAdmin,
    revokeAdmin,
  } = useAramStore();

  useEffect(() => {
    if (authUser) {
      setAuthModalOpen(false);
    }
  }, [authUser]);

  if (!authReady || !playersLoaded || (authUser && authFormLoading)) {
    return (
      <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-slate-700 border-t-amber-400" />
          <p className="text-xs text-slate-400">내전 데이터 불러오는 중...</p>
        </div>
      </div>
    );
  }

  if (authUser && !currentPlayerProfile) {
    return (
      <SignupScreen
        user={authUser}
        onRegister={registerMemberProfile}
        onLogout={logout}
      />
    );
  }

  const effectiveTab: ActiveTab =
    activeTab === 'admin' && !isAdmin ? 'draft' : activeTab;

  const selectedPlayer = selectedPlayerId
    ? playerMap.get(selectedPlayerId) ?? null
    : null;

  const handleSelectTab = (tab: SharedTab) => {
    setActiveTab(tab);
  };

  const handleOpenAdminTab = () => {
    if (!isAdmin) return;
    setActiveTab('admin');
    if (!adminUnlocked) {
      setPasscodeModalOpen(true);
    }
  };

  return (
    <div className="min-h-screen text-slate-100 flex flex-col pb-16 md:pb-0">
      {/* Top Bar: Compact App Bar on mobile, 3-zone header on md+ */}
      <header className="border-b border-slate-800/85 bg-[#0B0F17]/95 backdrop-blur-md sticky top-0 z-20">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-2 sm:gap-6 md:gap-8 px-3 sm:px-6 py-2.5 sm:py-3.5">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleSelectTab('draft')}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-50 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
          >
            칼바람 증강 내전
          </button>

          {/* Zone 2: Clean single-line text navigation links (Desktop md+) */}
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium"
            aria-label="주요 메뉴"
          >
            <button
              type="button"
              onClick={() => handleSelectTab('draft')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                effectiveTab === 'draft'
                  ? 'border-amber-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              팀 드래프트
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('damage')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                effectiveTab === 'damage'
                  ? 'border-amber-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              딜량내기
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('stats')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                effectiveTab === 'stats'
                  ? 'border-amber-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              개인 승률 ({state.players.length})
            </button>
            <button
              type="button"
              onClick={() => handleSelectTab('history')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                effectiveTab === 'history'
                  ? 'border-amber-400 text-slate-100'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              전적 기록 ({state.matches.length})
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={handleOpenAdminTab}
                className={`inline-flex items-center gap-1.5 border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                  effectiveTab === 'admin'
                    ? 'border-amber-400 text-amber-300'
                    : 'border-transparent text-slate-400 hover:text-amber-200'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                관리자 모드
              </button>
            )}
          </nav>

          {/* Zone 3: User identity + QR Share + Own Profile + Login/Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {currentPlayerProfile && (
              <button
                type="button"
                onClick={() => setSelectedPlayerId(currentPlayerProfile.id)}
                className="hidden sm:inline text-xs font-medium text-slate-300 hover:text-amber-300 transition-colors whitespace-nowrap"
                title="내 승률 보기"
              >
                {formatPlayerDisplayName(
                  currentPlayerProfile.name,
                  currentPlayerProfile.nickname
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShareQrOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap shrink-0"
              title="사이트 QR 코드 공유"
              aria-label="QR 공유"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">QR 공유</span>
            </button>
            {authUser && currentPlayerProfile ? (
              <>
                <OwnProfilePopover
                  profile={currentPlayerProfile}
                  onUpdateOwnProfile={updateOwnProfile}
                />
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2 sm:px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                  title="로그아웃"
                  aria-label="로그아웃"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">로그아웃</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="sm:hidden">로그인</span>
                <span className="hidden sm:inline">로그인 / 회원가입</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content with Left & Right Empty-Space Sidebar Ad Rails */}
      <div className="mx-auto flex w-full max-w-[1740px] flex-1 items-start justify-center gap-4 px-2.5 sm:px-4 py-3 sm:py-6">
        <aside
          className="hidden min-[1440px]:block w-[160px] shrink-0 sticky top-20"
          aria-label="좌측 광고 영역"
        >
          <SidebarAdRail side="left" />
        </aside>

        <main className="min-w-0 w-full max-w-[1360px] flex-1 px-0 sm:px-2">
          {effectiveTab === 'draft' && (
          <DraftWorkspace
            currentUid={authUser?.uid ?? ''}
            isAdmin={isAdmin}
            adminUnlocked={adminUnlocked}
            adminMode={adminMode}
            isAdminActive={isAdminActive}
            onToggleAdminMode={setAdminMode}
            onRequestAdminUnlock={() => setPasscodeModalOpen(true)}
            format={state.format}
            mainStake={state.mainStake}
            players={state.players}
            participantPlayers={participantPlayers}
            waitlistPlayers={waitlistPlayers}
            excludedPlayers={excludedPlayers}
            onlinePlayerIds={onlinePlayerIds}
            team1Players={team1Players}
            team2Players={team2Players}
            team1CaptainId={state.team1CaptainId}
            team2CaptainId={state.team2CaptainId}
            draftMode={state.draftMode}
            draftModeConfirmed={state.draftModeConfirmed}
            rpsTeam1Choice={state.rpsTeam1Choice}
            rpsTeam2Choice={state.rpsTeam2Choice}
            rpsLastTieText={state.rpsLastTieText}
            rpsWinnerTeam={state.rpsWinnerTeam}
            draftTurnIndex={state.draftTurnIndex}
            draftPendingIds={state.draftPendingIds}
            statsMap={statsMap}
            currentSets={state.currentSets}
            currentMatchRecordedId={state.currentMatchRecordedId}
            matchStarted={state.matchStarted}
            depositStatus={state.depositStatus}
            activeOverlay={state.activeOverlay}
            sideBets={state.sideBets}
            onSetFormat={setFormat}
            onSetMainStake={setMainStake}
            onAddPlayer={addPlayer}
            onUpdatePlayer={updatePlayer}
            onDeletePlayer={deletePlayer}
            onAssignToTeam={assignToTeam}
            onUnassignPlayer={unassignPlayer}
            onMoveToWaitlist={moveToWaitlist}
            onReturnToParticipants={returnToParticipants}
            onExcludeFromWaitlist={excludeFromWaitlist}
            onAssignCaptain={assignCaptain}
            onClearCaptain={clearCaptain}
            onSetDraftMode={setDraftMode}
            onConfirmDraftMode={confirmDraftModeSelection}
            onSubmitRpsChoice={submitRpsChoice}
            onCancelPendingPick={cancelPendingPick}
            onConfirmDraftTurn={confirmDraftTurn}
            onSwapTeams={swapTeams}
            onClearTeams={clearTeams}
            onStartActiveMatch={startActiveMatch}
            onRecordSetWinner={recordSetWinner}
            onUpdateDepositStatus={updateDepositStatus}
            onSetActiveOverlay={setActiveOverlay}
            onAddSideBet={addSideBet}
            onToggleSideBetAcceptor={toggleSideBetAcceptor}
            onToggleSelectSideBetAcceptor={toggleSelectSideBetAcceptor}
            onDeleteSideBet={deleteSideBet}
            onStartNextMatch={startNextMatch}
            onSelectPlayer={setSelectedPlayerId}
          />
        )}

        {effectiveTab === 'damage' && <DamageBetView />}

        {effectiveTab === 'stats' && (
          <PlayerStatsView
            players={state.players}
            statsMap={statsMap}
            isAdminActive={isAdminActive}
            onUpdatePlayer={updatePlayer}
            onResetPlayerStats={resetPlayerStats}
            onResetAllStats={resetAllStats}
            onSelectPlayer={setSelectedPlayerId}
            onGoToDraft={() => handleSelectTab('draft')}
          />
        )}

        {effectiveTab === 'history' && (
          <MatchHistoryView
            matches={state.matches}
            isAdminActive={isAdminActive}
            onDeleteMatch={deleteMatch}
            onClearAllMatches={clearAllMatches}
            onGoToDraft={() => handleSelectTab('draft')}
          />
        )}

        {effectiveTab === 'admin' && authUser && isAdmin && (
          <AdminView
            currentUid={authUser.uid}
            adminUnlocked={adminUnlocked}
            adminMode={adminMode}
            onRequestUnlock={() => setPasscodeModalOpen(true)}
            onToggleAdminMode={setAdminMode}
            onLockAdminMode={lockAdminMode}
            players={state.players}
            admins={admins}
            state={state}
            onUpdatePlayer={updatePlayer}
            onDeletePlayer={deletePlayer}
            onClearAllMatches={clearAllMatches}
            onResetAllStats={resetAllStats}
            onResetPlayerStats={resetPlayerStats}
            onGrantAdmin={grantAdmin}
            onRevokeAdmin={revokeAdmin}
          />
        )}
        </main>

        <aside
          className="hidden min-[1440px]:block w-[160px] shrink-0 sticky top-20"
          aria-label="우측 광고 영역"
        >
          <SidebarAdRail side="right" />
        </aside>
      </div>

      {/* Quiet Public Footer */}
      <footer className="border-t border-slate-800/70 bg-[#0B0F17]/80">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 py-3 sm:py-4 text-[11px] sm:text-xs text-slate-500">
          <span>칼바람 증강 내전 · 실시간 팀 드래프트 & 3판 2선승 전적 관리</span>
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setShareQrOpen(true)}
              className="inline-flex items-center gap-1 text-amber-400/90 hover:text-amber-300 transition-colors whitespace-nowrap"
            >
              <QrCode className="h-3.5 w-3.5" />
              QR 코드 공유
            </button>
            <span aria-hidden="true" className="text-slate-700">
              ·
            </span>
            <a
              href="https://discord.gg/wGmSbwpUSv"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
            >
              디스코드 채널
            </a>
            <span aria-hidden="true" className="text-slate-700">
              ·
            </span>
            <a
              href="https://op.gg/desktop/ko/downloads"
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 hover:text-sky-300 transition-colors whitespace-nowrap"
            >
              OP.GG 다운로드
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar (< md) */}
      <nav
        aria-label="모바일 하단 메뉴"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-800/90 bg-[#0B0F17]/95 backdrop-blur-md"
      >
        <div
          className={`grid h-14 items-center ${
            isAdmin ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelectTab('draft')}
            className={`flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
              effectiveTab === 'draft'
                ? 'text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="h-5 w-5" />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
              드래프트
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('damage')}
            className={`flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
              effectiveTab === 'damage'
                ? 'text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Flame className="h-5 w-5" />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
              딜량내기
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('stats')}
            className={`flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
              effectiveTab === 'stats'
                ? 'text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart3 className="h-5 w-5" />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
              승률 ({state.players.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectTab('history')}
            className={`flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
              effectiveTab === 'history'
                ? 'text-amber-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <History className="h-5 w-5" />
            <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
              전적 ({state.matches.length})
            </span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={handleOpenAdminTab}
              className={`flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
                effectiveTab === 'admin'
                  ? 'text-amber-400'
                  : 'text-slate-400 hover:text-amber-200'
              }`}
            >
              <Shield className="h-5 w-5" />
              <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                관리자
              </span>
            </button>
          )}
        </div>
      </nav>

      <PlayerDetailModal
        player={selectedPlayer}
        todayStats={
          selectedPlayer ? todayStatsMap.get(selectedPlayer.id) : undefined
        }
        totalStats={
          selectedPlayer ? statsMap.get(selectedPlayer.id) : undefined
        }
        matches={state.matches}
        onClose={() => setSelectedPlayerId('')}
      />

      <ShareQrModal
        open={shareQrOpen}
        onClose={() => setShareQrOpen(false)}
      />

      {!authUser && authModalOpen && (
        <LoginScreen
          isModal
          onClose={() => setAuthModalOpen(false)}
          onLoginGoogle={loginWithGoogle}
          onSignupIdPassword={signupWithIdPassword}
          onLoginIdPassword={loginWithIdPassword}
          onOpenShareQr={() => {
            setAuthModalOpen(false);
            setShareQrOpen(true);
          }}
          authFormLoading={authFormLoading}
          authFormError={authFormError}
        />
      )}

      {isAdmin && (
        <AdminPasscodeModal
          open={passcodeModalOpen}
          configured={adminPasscodeConfigured}
          onClose={() => setPasscodeModalOpen(false)}
          onVerify={verifyAndUnlockAdmin}
          onSetup={setupAndUnlockAdmin}
        />
      )}
    </div>
  );
}

export default App;
