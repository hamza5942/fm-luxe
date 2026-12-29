export type UserRole = 'ADMIN' | 'EMPLOYEE';
export interface AuthSession {
    email: string;
    role: UserRole;
    issuedAt: string;
}
export interface AuthService {
    login(email: string, password: string, rememberTerminal: boolean): Promise<AuthSession>;
    logout(): Promise<void>;
    getSession(): Promise<AuthSession | null>;
}
export declare const authService: AuthService;
