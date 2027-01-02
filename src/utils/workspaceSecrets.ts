import { UserWorkspaceSnapshot } from '../types';

/** I token danno accesso al bot e al repository: restano solo sul dispositivo. */
export function stripCloudSecrets(workspace: UserWorkspaceSnapshot): UserWorkspaceSnapshot {
  const { botToken: _botToken, githubPat: _githubPat, ...telegramCfg } = workspace.telegramCfg;
  return { ...workspace, telegramCfg: telegramCfg as UserWorkspaceSnapshot['telegramCfg'] };
}

/**
 * Ripristina i token del dispositivo nel workspace scaricato. I token ancora presenti
 * nelle righe cloud salvate da versioni precedenti si recuperano una volta sola.
 */
export function mergeLocalSecrets(
  remote: UserWorkspaceSnapshot,
  local: UserWorkspaceSnapshot
): UserWorkspaceSnapshot {
  return {
    ...remote,
    telegramCfg: {
      ...local.telegramCfg,
      ...remote.telegramCfg,
      botToken: local.telegramCfg.botToken || remote.telegramCfg?.botToken || '',
      githubPat: local.telegramCfg.githubPat || remote.telegramCfg?.githubPat || '',
    },
  };
}
