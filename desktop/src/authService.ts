export type UserRole = 'ADMIN' | 'EMPLOYEE';
export interface AuthSession { email: string; role: UserRole; issuedAt: string }
export interface AuthService {
  login(email: string, password: string, rememberTerminal: boolean): Promise<AuthSession>;
  logout(): Promise<void>;
  getSession(): Promise<AuthSession | null>;
}

function desktopBridge() {
  if (!window.fmIms) throw new Error('Electron preload bridge is unavailable. Restart the FM IMS desktop app to load the updated bridge.');
  return window.fmIms;
}

export const authService: AuthService = {
  async login(email, password, rememberTerminal) {
    return desktopBridge().authLogin(email, password, rememberTerminal);
  },
  async logout() {
    await desktopBridge().authLogout();
  },
  async getSession() {
    return desktopBridge().authSession();
  },
};
