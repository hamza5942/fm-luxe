import type { InventoryCatalogItem } from '@fm-ims/shared';
type PrintSettings = {
    labelPrinter: string;
    receiptPrinter: string;
    receiptWidthMm: 58 | 80;
};
type HardwareDependencies = {
    ipcMain: {
        handle(channel: string, listener: (event: unknown, ...args: any[]) => unknown): void;
    };
    getSettings(): PrintSettings;
    getCashier?(): string;
    getInventory(): Promise<InventoryCatalogItem[]>;
    printHtml(html: string, title: string, printer: string, pageSize?: {
        width: number;
        height: number;
    }): Promise<{
        accepted: boolean;
        mode: string;
        warning?: string;
    }>;
};
export declare function registerHardwareHandlers(deps: HardwareDependencies): void;
export {};
