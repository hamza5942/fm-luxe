import { useEffect, useMemo, useRef, useState } from "react";
import { CompleteSaleRequestSchema } from "@fm-ims/shared";
import type {
  CompleteSaleRequest,
  InventoryCatalogItem,
  PurchaseRecord,
} from "@fm-ims/shared";
import { authService, type AuthSession } from "./authService";
import OnlineOrdersPage from "./OnlineOrdersPage";
import {
  Activity,
  Archive,
  ArrowDownToLine,
  ArrowLeftRight,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  Cloud,
  CreditCard,
  FileText,
  Eye,
  EyeOff,
  Headphones,
  History,
  LayoutGrid,
  LogOut,
  Mail,
  Package,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  UserRound,
  Wallet,
  X,
} from "lucide-react";

type Screen =
  | "Sale"
  | "Online Orders"
  | "Items & Catalog"
  | "QR Label Studio"
  | "Purchases"
  | "Purchase Returns"
  | "Sales Returns"
  | "Stock Ledger"
  | "Hardware & Settings";
const nav: { label: Screen; icon: typeof ShoppingCart }[] = [
  { label: "Sale", icon: ShoppingCart },
  { label: "Online Orders", icon: ShoppingBag },
  { label: "Items & Catalog", icon: Package },
  { label: "QR Label Studio", icon: QrCode },
  { label: "Purchases", icon: ShoppingBag },
  { label: "Purchase Returns", icon: RotateCcw },
  { label: "Sales Returns", icon: ArrowLeftRight },
  { label: "Stock Ledger", icon: ClipboardCheck },
  { label: "Hardware & Settings", icon: Settings },
];
type InventoryItem = InventoryCatalogItem;
const toProductRow = (item: InventoryItem): string[] => [
  item.itemUid,
  item.sku,
  `${item.brand} ${item.model}`.trim(),
  item.color,
  item.size,
  item.conditionGrade,
  item.status === "IN_STOCK" ? "IN STOCK" : item.status.replace("_", " "),
  String(item.unitCostPkr),
  String(item.pricePkr),
  item.binLocation ?? "",
];
const ledger: string[][] = [];
const money = (value: string) => `${value} PKR`;

export default function App() {
  const [screen, setScreen] = useState<Screen>("Sale");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const announce = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };
  const productRows = useMemo(() => inventory.map(toProductRow), [inventory]);
  const filtered = useMemo(
    () =>
      productRows.filter((row) =>
        row.join(" ").toLowerCase().includes(query.toLowerCase()),
      ),
    [productRows, query],
  );
  const refreshInventory = async () => {
    try {
      setInventory(await window.fmIms.listInventory());
    } catch {
      setInventory([]);
      announce("Could not load inventory from the API.");
    }
  };
  const signOut = async () => {
    await authService.logout().catch(() => undefined);
    setSession(null);
    setAuthLoading(false);
    setScreen("Sale");
    setQuery("");
    setSelected([]);
  };
  const signIn = async (nextSession: AuthSession) => {
    setScreen("Sale");
    setQuery("");
    setSelected([]);
    setSession(nextSession);
  };
  const permittedNav =
    session?.role === "EMPLOYEE"
      ? nav.filter(
          (item) => item.label === "Sale" || item.label === "Online Orders" || item.label === "Sales Returns",
        )
      : nav;
  useEffect(() => {
    if (
      session?.role === "EMPLOYEE" &&
      screen !== "Sale" &&
      screen !== "Sales Returns"
    )
      setScreen("Sale");
  }, [session, screen]);
  useEffect(() => {
    if (!session) {
      setInventory([]);
      return;
    }
    let active = true;
    void window.fmIms
      .listInventory()
      .then((items) => {
        if (active) setInventory(items);
      })
      .catch(() => {
        if (active) setInventory([]);
      });
    return () => {
      active = false;
    };
  }, [session]);
  useEffect(() => {
    if (!session) return;
    void window.fmIms
      .syncQueue()
      .then((result) => {
        const conflict = result.conflicts[0];
        if (conflict)
          announce(`Sync conflict ${conflict.status}: ${conflict.detail}`);
      })
      .catch(() => undefined);
  }, [session]);
  useEffect(() => {
    let active = true;
    void authService
      .getSession()
      .then((value) => {
        if (active) setSession(value);
      })
      .catch(() => {
        if (active) setSession(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  if (authLoading)
    return (
      <main className="auth-loading">
        FM IMS ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Connecting to secure sign
        inÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦
      </main>
    );
  if (!session) return <Login onLogin={signIn} onLogout={signOut} />;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark">
            <img src="/brand/fm-luxe-mark.png" alt="" />
          </div>
          <div>
            <b className="brand-name">FM Luxe</b>
            <small className="brand-caption">FOOTWEAR OPERATIONS</small>
          </div>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          {permittedNav.map(({ label, icon: Icon }) => (
            <button
              key={label}
              aria-label={label}
              onClick={() => {
                setScreen(label);
                setQuery("");
              }}
              className={`nav-item ${screen === label ? "selected" : ""}`}
              aria-current={screen === label ? "page" : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-sync">
            <Cloud size={14} />
            <span>Cloud Sync</span>
            <b>Status unavailable</b>
          </div>
          <div className="profile">
            <div className="profile-avatar">
              {session.email.slice(0, 2).toUpperCase()}
            </div>
            <div className="profile-name">
              <b>{session.email}</b>
              <small>
                {session.role === "ADMIN" ? "Administrator" : "Employee"}{" "}
                ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Counter 01
              </small>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-logout"
            onClick={signOut}
            aria-label="Log out"
            title="Log out"
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-heading">
            <h1>{screen === "Sale" ? "SALE" : screen}</h1>
          </div>
        </header>
        <div className="content">
          {screen !== "Sale" && screen !== "Purchases" && (
            <PageIntro screen={screen} />
          )}
          {screen === "Sale" && (
            <Sale
              inventory={inventory}
              onAction={announce}
              onInventoryChanged={() => void refreshInventory()}
            />
          )}
          {screen === "Online Orders" && <OnlineOrdersPage onAction={announce} />}
          {screen === "Items & Catalog" && (
            <div className="data-view">
              <Catalog
                query={query}
                setQuery={setQuery}
                rows={filtered}
                selected={selected}
                setSelected={setSelected}
                onAction={announce}
              />
            </div>
          )}
          {screen === "QR Label Studio" && (
            <Labels products={productRows} onAction={announce} />
          )}
          {screen === "Purchases" && (
            <Purchases
              onAction={announce}
              onSaved={() => void refreshInventory()}
            />
          )}
          {screen === "Purchase Returns" && (
            <PurchaseReturns products={productRows} onAction={announce} />
          )}
          {screen === "Sales Returns" && <SalesReturns onAction={announce} />}
          {screen === "Stock Ledger" && (
            <div className="data-view">
              <Ledger onAction={announce} />
            </div>
          )}
          {screen === "Hardware & Settings" && <Hardware onAction={announce} />}
        </div>
      </main>
      {toast && (
        <div role="status" className="toast">
          <CheckCircle2 size={16} />
          {toast}
        </div>
      )}
    </div>
  );
}

function Login({
  onLogin,
  onLogout,
}: {
  onLogin: (session: AuthSession) => void | Promise<void>;
  onLogout: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onLogin(await authService.login(email, password, remember));
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Sign in failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="login-view">
      <button type="button" className="login-logout" onClick={onLogout}>
        <LogOut size={14} />
        Logout
      </button>
      <section className="login-card" aria-label="FM IMS sign in">
        <header className="login-brand">
          <img src="/brand/fm-luxe-mark.png" alt="FM Luxe sole and monogram" />
          <div>
            <h1>FM IMS</h1>
            <p>FOOTWEAR OPERATIONS</p>
          </div>
        </header>
        <div className="login-welcome">
          <span>COUNTER ACCESS</span>
          <h2>Welcome back</h2>
          <p>Sign in to continue to your workspace.</p>
        </div>
        <form onSubmit={(event) => void submit(event)}>
          <label className="login-field">
            <span>Username or email</span>
            <div>
              <Mail size={16} />
              <input
                type="text"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin or name@example.com"
                required
              />
            </div>
          </label>
          <label className="login-field">
            <span>Password</span>
            <div>
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </label>
          <label className="remember-terminal">
            <input
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
            />
            <span>Remember this counter terminal</span>
          </label>
          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}
          <button className="login-submit" type="submit" disabled={busy}>
            {busy ? (
              "SIGNING INÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦"
            ) : (
              <>
                SIGN IN <kbd>ENTER</kbd>
              </>
            )}
          </button>
        </form>
        <footer className="login-footer">
          <span>FM LUXE</span>
          <i />
          SECURE COUNTER SIGN IN
        </footer>
      </section>
    </main>
  );
}

function PageIntro({ screen }: { screen: Screen }) {
  const descriptions: Record<Screen, string> = {
    Sale: "Scan a serialized footwear label to add an item to the sale.",
    "Online Orders": "Review storefront orders, confirm payments, and update fulfillment status.",
    "Items & Catalog":
      "Manage unique footwear items, condition grades, serials, and bin locations.",
    "QR Label Studio":
      "Generate and print serialized QR labels for shoeboxes and hangtags.",
    Purchases:
      "Log supplier lots, allocate landed costs, and receive footwear into stock.",
    "Purchase Returns":
      "Process supplier claims for defective or mismatched footwear.",
    "Sales Returns":
      "Inspect returned items and record the customer resolution.",
    "Stock Ledger":
      "Review inventory movements, cycle counts, and audit activity.",
    "Hardware & Settings":
      "Configure scanners, printers, synchronization, and staff access.",
  };
  return (
    <div className="page-intro">
      <div>
        <h1>{screen.toUpperCase()}</h1>
        <p>{descriptions[screen]}</p>
      </div>
    </div>
  );
}
function Metric({
  title,
  value,
  note,
}: {
  title: string;
  value: string;
  note: string;
}) {
  return (
    <article className="metric-card">
      <span>{title}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}
function Button({
  children,
  primary = false,
  onClick,
  disabled = false,
}: {
  children: React.ReactNode;
  primary?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      className={`button ${primary ? "primary" : "secondary"}`}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function Card({
  title,
  children,
  className = "",
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-heading">
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}
function Catalog({
  query,
  setQuery,
  rows,
  selected,
  setSelected,
  onAction,
}: {
  query: string;
  setQuery: (value: string) => void;
  rows: string[][];
  selected: string[];
  setSelected: (value: string[]) => void;
  onAction: (message: string) => void;
}) {
  const toggle = (id: string) =>
    setSelected(
      selected.includes(id)
        ? selected.filter((value) => value !== id)
        : [...selected, id],
    );
  return (
    <>
      <div className="metric-grid">
        <Metric
          title="CATALOG ITEMS"
          value={`${rows.length} items`}
          note="Loaded from PostgreSQL"
        />
        <Metric
          title="IN STOCK"
          value={`${rows.filter((row) => row[6] === "IN STOCK").length} items`}
          note="Available to sell"
        />
        <Metric
          title="SOLD"
          value={`${rows.filter((row) => row[6] === "SOLD").length} items`}
          note="Recorded in inventory"
        />
      </div>
      <div className="toolbar">
        <label className="search-box">
          <Search size={17} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search UID, SKU, brand, model, binÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¦"
          />
        </label>
        <Button
          disabled={selected.length === 0}
          onClick={() => onAction(`Preparing ${selected.length} QR labels`)}
        >
          <Printer size={15} /> Print selected QR ({selected.length})
        </Button>
      </div>
      <div className="table-panel">
        <div className="table-caption">
          Showing {rows.length} inventory items
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Select visible items"
                    checked={
                      rows.length > 0 &&
                      rows.every((row) => selected.includes(row[0]))
                    }
                    onChange={(event) =>
                      setSelected(
                        event.target.checked ? rows.map((row) => row[0]) : [],
                      )
                    }
                  />
                </th>
                {[
                  "ITEM UID",
                  "SKU / LOT",
                  "BRAND & MODEL",
                  "EU SIZE",
                  "CONDITION GRADE",
                  "STATUS",
                  "COST (PKR)",
                  "PRICE (PKR)",
                  "BIN",
                  "ACTIONS",
                ].map((title) => (
                  <th key={title}>{title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row[0]}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selected.includes(row[0])}
                      aria-label={`Select ${row[0]}`}
                      onChange={() => toggle(row[0])}
                    />
                  </td>
                  {[
                    row[0],
                    row[1],
                    row[2],
                    row[4],
                    row[5],
                    row[6],
                    row[7],
                    row[8],
                    row[9],
                  ].map((cell, index) => (
                    <td key={`${row[0]}-${index}`}>
                      {index === 2 ? (
                        <>
                          <b>{cell}</b>
                          <small className="subcell">{row[3]}</small>
                        </>
                      ) : index === 4 ? (
                        <span className="grade">{cell}</span>
                      ) : index === 5 ? (
                        <Status value={cell} />
                      ) : (
                        cell
                      )}
                    </td>
                  ))}
                  <td className="row-actions">
                    <Button
                      onClick={() => onAction(`Print queued for ${row[0]}`)}
                    >
                      <Printer size={14} /> Print QR
                    </Button>
                    <button
                      className="icon-button"
                      aria-label={`Edit ${row[0]}`}
                      onClick={() => onAction(`Editing ${row[0]}`)}
                    >
                      <SlidersHorizontal size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && (
            <div className="empty-state">
              No items match
              ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Â¦ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œ
              {query}
              ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â.
              Clear the search or check the spelling.
            </div>
          )}
        </div>
        <TableFooter count={rows.length} total={String(rows.length)} />
      </div>
    </>
  );
}
function Status({ value }: { value: string }) {
  return (
    <span
      className={`status ${value === "IN STOCK" || value === "CONNECTED" || value === "READY" ? "success" : value === "SOLD" ? "neutral" : "warning"}`}
    >
      <i />
      {value}
    </span>
  );
}
function TableFooter({ count, total }: { count: number; total: string }) {
  return (
    <div className="table-footer">
      <span>
        {count} of {total} items
      </span>
    </div>
  );
}
function ScanBar() {
  return (
    <label className="scan-bar">
      <QrCode size={23} />
      <input placeholder="Scan item QR [F2 for manual lookup]" />
      <Status value="SCANNER READY (USB HID)" />
    </label>
  );
}
type SaleItem = {
  itemUid: string;
  sku: string;
  name: string;
  color: string;
  size: string;
  unitPricePkr: number;
  quantity: number;
  availableQuantity: number;
};
const pendingSaleKey = "fm-ims.sale.pending.v1";
const lastCompletedSaleKey = "fm-ims.sale.last-completed.v1";
type LastCompletedSale = {
  receiptNumber: string;
  totalPkr: number;
  paymentMethod: "CASH" | "CREDIT";
  completedAt: string;
};
function readLastCompletedSale(): LastCompletedSale | null {
  try {
    const value = JSON.parse(
      window.localStorage.getItem(lastCompletedSaleKey) ?? "null",
    ) as Partial<LastCompletedSale> | null;
    return value &&
      typeof value.receiptNumber === "string" &&
      typeof value.totalPkr === "number" &&
      (value.paymentMethod === "CASH" || value.paymentMethod === "CREDIT") &&
      typeof value.completedAt === "string"
      ? (value as LastCompletedSale)
      : null;
  } catch {
    return null;
  }
}
function readPendingSale(): CompleteSaleRequest | null {
  try {
    const stored = window.localStorage.getItem(pendingSaleKey);
    if (!stored) return null;
    const parsed = CompleteSaleRequestSchema.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
const saleProduct = (item: InventoryItem): SaleItem => ({
  itemUid: item.itemUid,
  sku: item.sku,
  name: `${item.brand} ${item.model}`.trim(),
  color: item.color,
  size: item.size,
  unitPricePkr: item.pricePkr,
  quantity: 1,
  availableQuantity: item.availableQuantity,
});
const pkr = (amount: number) => `PKR ${amount.toLocaleString("en-PK")}`;
const shoeThumb = (color: string) => {
  const backgrounds: Record<string, string> = {
    "Cream Black": "#e8dfd1",
    Grey: "#e7e6e2",
    "Nimbus Cloud": "#e2e5e7",
    "Infrared OG": "#eadfd9",
    "Mindful Vanilla": "#e9e4d8",
  };
  const background = backgrounds[color] ?? "#e8dfd1";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 64"><rect width="80" height="64" rx="8" fill="${background}"/><path d="M12 40c7-2 12-12 17-21l8 3 9 12 17 5c5 2 8 4 8 8 0 3-3 5-8 5H20c-8 0-12-3-12-7 0-2 1-4 4-5Z" fill="#292723"/><path d="m29 28 8 5m-3-9 8 9m-1-4 6 6M17 47h52" fill="none" stroke="#faf8f5" stroke-width="2" stroke-linecap="round"/><path d="M20 52c9 2 30 2 47 0" fill="none" stroke="#7e7468" stroke-width="2"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};
function Sale({
  inventory,
  onAction,
  onInventoryChanged,
}: {
  inventory: InventoryItem[];
  onAction: (message: string) => void;
  onInventoryChanged: () => void;
}) {
  const pendingSale = useRef<CompleteSaleRequest | null>(readPendingSale());
  const [cart, setCart] = useState<SaleItem[]>(
    () =>
      pendingSale.current?.items.map((item) => {
        const row = inventory.find(
          (product) => product.itemUid === item.itemUid,
        );
        return {
          ...item,
          sku: row?.sku ?? "",
          color: row?.color ?? "",
          availableQuantity: Math.max(
            row?.availableQuantity ?? 0,
            item.quantity,
          ),
        };
      }) ?? [],
  );
  const [scanValue, setScanValue] = useState("");
  const [discountInput, setDiscountInput] = useState(() =>
    String(pendingSale.current?.discountPercent ?? 0),
  );
  const [customerName, setCustomerName] = useState(
    () => pendingSale.current?.customerName ?? "",
  );
  const [customerPhone, setCustomerPhone] = useState(
    () => pendingSale.current?.customerPhone ?? "",
  );
  const [couponInput, setCouponInput] = useState(
    () => pendingSale.current?.couponCode ?? "",
  );
  const [couponCode, setCouponCode] = useState(
    () => pendingSale.current?.couponCode ?? "",
  );
  const [paymentMethod, setPaymentMethod] = useState<"CASH" | "CREDIT">(
    () => pendingSale.current?.paymentMethod ?? "CASH",
  );
  const [manualLookup, setManualLookup] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retryPending, setRetryPending] = useState(
    () => pendingSale.current !== null,
  );
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [cashReceivedInput, setCashReceivedInput] = useState("");
  const [lastCompletedSale, setLastCompletedSale] =
    useState<LastCompletedSale | null>(readLastCompletedSale);
  const scanRef = useRef<HTMLInputElement>(null);
  const cashInputRef = useRef<HTMLInputElement>(null);
  const quantityInputs = useRef<Record<string, HTMLInputElement | null>>({});
  useEffect(() => {
    if (inventory.length === 0) return;
    setCart((current) =>
      current.map((line) => {
        const item = inventory.find(
          (candidate) => candidate.itemUid === line.itemUid,
        );
        return item
          ? {
              ...line,
              sku: item.sku,
              color: item.color,
              availableQuantity: Math.max(
                item.availableQuantity,
                line.quantity,
              ),
            }
          : line;
      }),
    );
  }, [inventory]);
  const subtotal = cart.reduce(
    (sum, item) => sum + item.unitPricePkr * item.quantity,
    0,
  );
  const discountPercent = Math.min(
    100,
    Math.max(0, Number(discountInput) || 0),
  );
  const discountPkr = Math.round((subtotal * discountPercent) / 100);
  const total = subtotal - discountPkr;
  const cashReceivedPkr = Math.max(
    0,
    Math.floor(Number(cashReceivedInput) || 0),
  );
  const changeDuePkr = Math.max(0, cashReceivedPkr - total);
  const cashValid = paymentMethod !== "CASH" || cashReceivedPkr >= total;
  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    const percent = code === "LUXE5" ? 5 : code === "FM10" ? 10 : 0;
    if (!percent) {
      onAction("Coupon not recognized. Try LUXE5 or FM10.");
      return;
    }
    setCouponCode(code);
    setCouponInput(code);
    setDiscountInput(String(percent));
    onAction(`${code} applied ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· ${percent}% discount`);
  };
  useEffect(() => {
    scanRef.current?.focus();
    const stopScanFocus = window.fmIms?.onScanFocus(() =>
      scanRef.current?.focus(),
    );
    const shortcuts = (event: KeyboardEvent) => {
      if (event.key === "F2") {
        event.preventDefault();
        setManualLookup(true);
        scanRef.current?.focus();
      }
      if (event.key === "F12") {
        if (cart.length === 0 || retryPending || submitting) return;
        event.preventDefault();
        setCashReceivedInput(paymentMethod === "CASH" ? String(total) : "0");
        setPaymentOpen(true);
      }
    };
    window.addEventListener("keydown", shortcuts);
    return () => {
      stopScanFocus?.();
      window.removeEventListener("keydown", shortcuts);
    };
  }, [cart.length, retryPending, submitting, paymentMethod, total]);
  useEffect(() => {
    if (!paymentOpen) return;
    if (paymentMethod === "CASH") cashInputRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPaymentOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [paymentOpen, paymentMethod]);
  const addScannedItem = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    let lookup = clean;
    try {
      const payload: unknown = JSON.parse(clean);
      if (payload && typeof payload === "object") {
        const record = payload as Record<string, unknown>;
        lookup = String(
          record.item_uid ??
            record.itemUid ??
            record.uid ??
            record.sku ??
            clean,
        );
      }
    } catch {
      /* USB HID scanner may send a plain item UID. */
    }
    const exactUid = inventory.find(
      (item) => item.itemUid.toLowerCase() === lookup.toLowerCase(),
    );
    const match =
      exactUid ??
      inventory.find(
        (item) =>
          item.sku.toLowerCase() === lookup.toLowerCase() &&
          item.status === "IN_STOCK",
      );
    if (!match || match.status !== "IN_STOCK" || match.availableQuantity < 1) {
      onAction(`No available item found for ${lookup}`);
      setScanValue("");
      return;
    }
    const alreadyInCart = cart.find((item) => item.itemUid === match.itemUid);
    if (alreadyInCart) {
      quantityInputs.current[match.itemUid]?.focus();
      setScanValue("");
      return;
    }
    setCart((current) => [...current, saleProduct(match)]);
    setScanValue("");
    setManualLookup(false);
  };
  async function completeSale() {
    if (submitting) return;
    if (cart.length === 0) {
      onAction("Scan at least one item before completing the sale");
      scanRef.current?.focus();
      return;
    }
    if (!cashValid) return;
    const request: CompleteSaleRequest = pendingSale.current ?? {
      client_txn_id: crypto.randomUUID(),
      items: cart.map(({ itemUid, name, size, unitPricePkr, quantity }) => ({
        itemUid,
        name,
        size,
        unitPricePkr,
        quantity,
      })),
      discountPercent,
      ...(customerName.trim() ? { customerName: customerName.trim() } : {}),
      ...(customerPhone.trim() ? { customerPhone: customerPhone.trim() } : {}),
      ...(couponCode ? { couponCode } : {}),
      paymentMethod,
      cashReceivedPkr: paymentMethod === "CASH" ? cashReceivedPkr : 0,
      changeDuePkr: paymentMethod === "CASH" ? changeDuePkr : 0,
    };
    pendingSale.current = request;
    window.localStorage.setItem(pendingSaleKey, JSON.stringify(request));
    setRetryPending(true);
    setSubmitting(true);
    try {
      const receipt = await window.fmIms.completeSale(request);
      const completed = {
        receiptNumber: receipt.receiptNumber,
        totalPkr: receipt.totalPkr,
        paymentMethod: receipt.paymentMethod,
        completedAt: receipt.createdAt,
      } satisfies LastCompletedSale;
      setLastCompletedSale(completed);
      window.localStorage.setItem(
        lastCompletedSaleKey,
        JSON.stringify(completed),
      );
      try {
        await window.fmIms.printReceipt(receipt);
      } catch {
        onAction("Sale saved; receipt could not be sent to the printer.");
      }
      pendingSale.current = null;
      window.localStorage.removeItem(pendingSaleKey);
      setRetryPending(false);
      setCart([]);
      setDiscountInput("0");
      setCustomerName("");
      setCustomerPhone("");
      setCouponInput("");
      setCouponCode("");
      setPaymentMethod("CASH");
      setCashReceivedInput("");
      setPaymentOpen(false);
      onInventoryChanged();
      onAction(
        receipt.paymentMethod === "CREDIT"
          ? `Sale saved ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· ${receipt.receiptNumber} ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· ${pkr(receipt.balanceDuePkr)} balance due`
          : `Sale saved ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· ${receipt.receiptNumber} ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· ${pkr(receipt.totalPkr)} paid`,
      );
      scanRef.current?.focus();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Sale could not be saved.";
      onAction(
        message === "ALREADY_SOLD" || message === "STATUS_MISMATCH"
          ? `Sale is queued locally ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· sync conflict: ${message}`
          : `Sale not saved: ${message}`,
      );
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <section
      className="sale-shell w-full max-w-none h-full overflow-hidden flex flex-col"
      aria-label="Sale checkout"
    >
      <div className={`sale-scan ${manualLookup ? "manual" : ""}`}>
        <QrCode size={22} />
        <input
          ref={scanRef}
          disabled={retryPending}
          value={scanValue}
          onChange={(event) => setScanValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addScannedItem(scanValue);
            }
          }}
          placeholder={
            manualLookup
              ? "Enter item UID or SKU and press Enter"
              : "Scan item QR / barcode ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· F2 for manual lookup"
          }
          aria-label="Scan item QR or enter item UID"
        />
        <button
          type="button"
          className="manual-button"
          disabled={retryPending}
          onClick={() => {
            setManualLookup(true);
            scanRef.current?.focus();
          }}
        >
          F2 Manual lookup
        </button>
      </div>
      <section className="sale-card">
        <div className="sale-card-heading">
          <h2>Sale Items</h2>
          {lastCompletedSale && (
            <span
              className="sale-completed-marker"
              title={`Completed ${new Date(lastCompletedSale.completedAt).toLocaleString()}`}
            >
              <CheckCircle2 size={13} /> Last sale:{" "}
              {lastCompletedSale.receiptNumber} Ãƒâ€šÃ‚Â·{" "}
              {pkr(lastCompletedSale.totalPkr)}
            </span>
          )}
          <span>
            {cart.length} {cart.length === 1 ? "pair" : "pairs"}
          </span>
        </div>
        <div className="sale-table-wrap">
          <table className="sale-table">
            <thead>
              <tr>
                <th>SR.</th>
                <th>IMAGE</th>
                <th>ITEM NAME</th>
                <th>QTY</th>
                <th>PRICE (PKR)</th>
                <th>LINE TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {cart.map((item) => (
                <tr key={item.itemUid}>
                  <td className="sale-serial">{item.sku || item.itemUid}</td>
                  <td>
                    <img
                      className="sale-thumb"
                      src={shoeThumb(item.color)}
                      alt={`${item.name} shoe thumbnail`}
                    />
                  </td>
                  <td className="sale-name-cell">
                    <b>
                      {item.name} ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· {item.color}{" "}
                      ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· Size {item.size}
                    </b>
                    <span className="sale-description">{item.itemUid}</span>
                  </td>
                  <td className="sale-quantity">
                    <input
                      ref={(element) => {
                        quantityInputs.current[item.itemUid] = element;
                      }}
                      aria-label={`Quantity for ${item.name}`}
                      type="number"
                      min={1}
                      max={Math.min(99, item.availableQuantity)}
                      value={item.quantity}
                      disabled={retryPending || submitting}
                      onChange={(event) => {
                        const quantity = Math.max(
                          1,
                          Math.min(
                            item.availableQuantity,
                            99,
                            Math.floor(Number(event.target.value) || 1),
                          ),
                        );
                        setCart((current) =>
                          current.map((line) =>
                            line.itemUid === item.itemUid
                              ? { ...line, quantity }
                              : line,
                          ),
                        );
                      }}
                    />
                  </td>
                  <td className="sale-price">{pkr(item.unitPricePkr)}</td>
                  <td className="sale-line-total">
                    {pkr(item.unitPricePkr * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {cart.length === 0 && (
            <div className="sale-empty">
              <QrCode size={24} />
              <span>Scan an item to start a sale</span>
            </div>
          )}
        </div>
        <div className="sale-checkout-footer">
          <div className="sale-checkout-left">
            <div className="sale-subtotal">
              <span>Subtotal</span>
              <strong>{pkr(subtotal)}</strong>
            </div>
            <div className="sale-customer-grid">
              <label className="sale-form-field">
                <span>Customer Name</span>
                <input
                  value={customerName}
                  disabled={retryPending}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Customer name"
                />
              </label>
              <label className="sale-form-field">
                <span>Customer Phone</span>
                <input
                  value={customerPhone}
                  disabled={retryPending}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  placeholder="Phone number"
                />
              </label>
            </div>
            <div className="sale-adjustment-grid">
              <div className="sale-coupon">
                <label htmlFor="coupon-code">Coupon Code</label>
                <div>
                  <input
                    id="coupon-code"
                    value={couponInput}
                    disabled={retryPending}
                    onChange={(event) => setCouponInput(event.target.value)}
                    placeholder="Enter code"
                  />
                  <button
                    type="button"
                    disabled={retryPending || !couponInput.trim()}
                    onClick={applyCoupon}
                  >
                    Apply
                  </button>
                </div>
                {couponCode && <small>{couponCode} applied</small>}
              </div>
              <label className="sale-discount-strip">
                <span>Discount (%)</span>
                <div className="sale-discount-control">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    value={discountInput}
                    disabled={retryPending}
                    onChange={(event) => setDiscountInput(event.target.value)}
                    aria-label="Discount percent"
                  />
                  <span className="sale-discount-deduction">
                    PKR {pkr(discountPkr)}
                  </span>
                </div>
              </label>
            </div>
          </div>
          <div className="sale-total-action">
            <fieldset className="sale-payments" disabled={retryPending}>
              <legend>Payment method</legend>
              <label className={paymentMethod === "CASH" ? "selected" : ""}>
                <input
                  type="radio"
                  name="payment"
                  value="CASH"
                  checked={paymentMethod === "CASH"}
                  onChange={() => setPaymentMethod("CASH")}
                />
                <Wallet size={14} />
                <span>
                  <b>CASH</b>
                  <small>Pay now</small>
                </span>
                {paymentMethod === "CASH" && <Check size={13} />}
              </label>
              <label className={paymentMethod === "CREDIT" ? "selected" : ""}>
                <input
                  type="radio"
                  name="payment"
                  value="CREDIT"
                  checked={paymentMethod === "CREDIT"}
                  onChange={() => setPaymentMethod("CREDIT")}
                />
                <CreditCard size={14} />
                <span>
                  <b>CREDIT</b>
                  <small>Pay later</small>
                </span>
                {paymentMethod === "CREDIT" && <Check size={13} />}
              </label>
            </fieldset>
            <div className="total-cost">
              <span>
                <small>SALE TOTAL</small>TOTAL COST
              </span>
              <strong>{pkr(total)}</strong>
            </div>
          </div>
        </div>
      </section>
      {paymentOpen && (
        <div
          className="payment-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPaymentOpen(false);
          }}
        >
          <section
            className="payment-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-title"
            onKeyDown={(event) => {
              if (event.key === "Enter" && cashValid && !submitting) {
                event.preventDefault();
                void completeSale();
              }
            }}
          >
            <header className="payment-modal-heading">
              <div>
                <span>FM LUXE ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· SALE PAYMENT</span>
                <h2 id="payment-title">Payment receipt</h2>
              </div>
              <button
                type="button"
                aria-label="Cancel payment"
                onClick={() => setPaymentOpen(false)}
              >
                <X size={18} />
              </button>
            </header>
            <div className="payment-total">
              <span>Sale Total (PKR)</span>
              <strong>{pkr(total)}</strong>
            </div>
            {paymentMethod === "CASH" ? (
              <label className="cash-received-field">
                <span>Cash Received</span>
                <input
                  ref={cashInputRef}
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={cashReceivedInput}
                  onChange={(event) => setCashReceivedInput(event.target.value)}
                  aria-label="Cash received in PKR"
                />
              </label>
            ) : (
              <div className="cash-received-field credit-note">
                <span>Payment method</span>
                <strong>CREDIT</strong>
              </div>
            )}
            <div
              className={`change-due ${paymentMethod === "CASH" && !cashValid ? "insufficient" : ""}`}
            >
              <span>
                {paymentMethod === "CASH"
                  ? changeDuePkr
                    ? "Change Due (PKR)"
                    : "Remaining / Change Due (PKR)"
                  : "Balance Due (PKR)"}
              </span>
              <strong>
                {pkr(
                  paymentMethod === "CREDIT"
                    ? total
                    : cashValid
                      ? changeDuePkr
                      : total - cashReceivedPkr,
                )}
              </strong>
            </div>
            {paymentMethod === "CASH" && !cashValid && (
              <p className="payment-validation">
                Cash received is less than the sale total.
              </p>
            )}
            <div className="payment-summary">
              <div className="payment-summary-heading">
                <b>Sale summary</b>
                <span>{paymentMethod}</span>
              </div>
              {cart.map((item) => (
                <div className="payment-summary-line" key={item.itemUid}>
                  <span>
                    {item.name} ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â {item.quantity}
                  </span>
                  <b>{pkr(item.unitPricePkr * item.quantity)}</b>
                </div>
              ))}
              {(discountPkr > 0 || couponCode) && (
                <div className="payment-summary-line discount">
                  <span>
                    Discount{" "}
                    {couponCode ? `(${couponCode})` : `(${discountPercent}%)`}
                  </span>
                  <b>PKR {pkr(discountPkr)}</b>
                </div>
              )}
            </div>
            <footer className="payment-modal-actions">
              <button
                type="button"
                className="payment-cancel"
                onClick={() => setPaymentOpen(false)}
              >
                Cancel <kbd>Esc</kbd>
              </button>
              <button
                type="button"
                className="payment-submit"
                disabled={!cashValid || submitting}
                onClick={() => void completeSale()}
              >
                {submitting
                  ? "SavingÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦"
                  : "Complete Sale"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}
function Field({ label, value }: { label: string; value: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input defaultValue={value} />
    </label>
  );
}
function Summary({
  rows,
  total,
  totalLabel,
}: {
  rows: string[][];
  total: string;
  totalLabel: string;
}) {
  return (
    <div className="summary-lines">
      {rows.map((row) => (
        <div key={row[0]}>
          <span>{row[0]}</span>
          <b>{row[1]}</b>
        </div>
      ))}
      <div className="summary-total">
        <strong>{totalLabel}</strong>
        <strong>{total}</strong>
      </div>
    </div>
  );
}
function Labels({
  products,
  onAction,
}: {
  products: string[][];
  onAction: (message: string) => void;
}) {
  return (
    <div className="split-layout">
      <Card title="LABEL SETUP">
        <Field label="Search footwear item" value="" />
        <Field
          label="Label format"
          value="Shoebox label ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· 50 ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â 30 mm"
        />
        <Button
          primary
          onClick={() => onAction("4 labels queued for printing")}
        >
          Generate & print labels <kbd>F12</kbd>
        </Button>
      </Card>
      <Card title="LABEL PREVIEW">
        <div className="label-grid">
          {products.slice(0, 4).map((row, index) => (
            <article className="print-label" key={row[0]}>
              <div className="label-brand">
                <b>FM Luxe</b>
                <b>PKR {row[8]}</b>
              </div>
              <strong>
                {row[2]} ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· {row[3]}
              </strong>
              <div className="label-code">
                <QrCode size={50} />
                <span>
                  UID: {row[0]}
                  <br />
                  PRICE: {row[8]} PKR
                </span>
              </div>
            </article>
          ))}
        </div>
      </Card>
    </div>
  );
}
type PurchaseDraftItem = {
  itemUid: string;
  sku: string;
  brand: string;
  model: string;
  size: string;
  color: string;
  conditionGrade: string;
  unitCostPkr: string;
  pricePkr: string;
  binLocation: string;
};
const emptyPurchaseItem = (): PurchaseDraftItem => ({
  itemUid: "",
  sku: "",
  brand: "",
  model: "",
  size: "",
  color: "",
  conditionGrade: "A",
  unitCostPkr: "",
  pricePkr: "",
  binLocation: "",
});
function Purchases({
  onAction,
  onSaved,
}: {
  onAction: (message: string) => void;
  onSaved: () => void;
}) {
  const [supplier, setSupplier] = useState("");
  const [invoiceRef, setInvoiceRef] = useState("");
  const [arrivalDate, setArrivalDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [freightCost, setFreightCost] = useState("");
  const [cleaningCost, setCleaningCost] = useState("");
  const [items, setItems] = useState<PurchaseDraftItem[]>([
    emptyPurchaseItem(),
  ]);
  const [records, setRecords] = useState<PurchaseRecord[]>([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    void window.fmIms
      .listPurchases()
      .then(setRecords)
      .catch(() => setRecords([]));
  }, []);
  const updateItem = (
    index: number,
    key: keyof PurchaseDraftItem,
    value: string,
  ) =>
    setItems((current) =>
      current.map((item, row) =>
        row === index ? { ...item, [key]: value } : item,
      ),
    );
  const total =
    items.reduce((sum, item) => sum + (Number(item.unitCostPkr) || 0), 0) +
    (Number(freightCost) || 0) +
    (Number(cleaningCost) || 0);
  const submitPurchase = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const itemPayload = items.map((item) => ({
      ...item,
      unitCostPkr: Number(item.unitCostPkr),
      pricePkr: Number(item.pricePkr),
      binLocation: item.binLocation.trim() || null,
    }));
    if (
      new Set(itemPayload.map((item) => item.itemUid.trim())).size !==
      itemPayload.length
    ) {
      onAction("Each pair needs a unique UID.");
      return;
    }
    setSaving(true);
    try {
      const result = await window.fmIms.createPurchase({
        clientTxnId: crypto.randomUUID(),
        supplier,
        supplierPhone: "",
        sourceType: "WHOLESALE",
        paymentMethod: "CASH",
        paidAmountPkr: 0,
        notes: "",
        qcVerified: false,
        invoiceRef,
        arrivalDate: arrivalDate || null,
        freightCostPkr: Number(freightCost) || 0,
        cleaningCostPkr: Number(cleaningCost) || 0,
        items: itemPayload,
      });
      onAction(
        `Purchase received: ${result.itemCount} item${result.itemCount === 1 ? "" : "s"} · ${pkr(result.totalCostPkr)}`,
      );
      setSupplier("");
      setInvoiceRef("");
      setFreightCost("");
      setCleaningCost("");
      setItems([emptyPurchaseItem()]);
      onSaved();
      void window.fmIms
        .listPurchases()
        .then(setRecords)
        .catch(() => undefined);
    } catch (error) {
      onAction(
        error instanceof Error ? error.message : "Unable to save purchase.",
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="purchases-shell">
      <form
        className="purchase-form"
        onSubmit={(event) => void submitPurchase(event)}
      >
        <section className="purchase-section">
          <div className="purchase-section-heading">
            <div>
              <span>01</span>
              <div>
                <h2>Supplier & shipment</h2>
                <p>Enter the supplier details for this incoming lot.</p>
              </div>
            </div>
          </div>
          <div className="purchase-fields purchase-shipment-fields">
            <PurchaseField
              label="Supplier name"
              value={supplier}
              onChange={setSupplier}
              placeholder="Supplier or company"
              required
            />
            <PurchaseField
              label="Invoice / bale reference"
              value={invoiceRef}
              onChange={setInvoiceRef}
              placeholder="Invoice reference"
              required
            />
            <PurchaseField
              label="Arrival date"
              type="date"
              value={arrivalDate}
              onChange={setArrivalDate}
            />
          </div>
        </section>
        <section className="purchase-section">
          <div className="purchase-section-heading">
            <div>
              <span>02</span>
              <div>
                <h2>Footwear items</h2>
                <p>Add one row for each serialized pair in this shipment.</p>
              </div>
            </div>
            <button
              className="purchase-add-button"
              type="button"
              onClick={() =>
                setItems((current) => [...current, emptyPurchaseItem()])
              }
            >
              <Plus size={14} /> Add item
            </button>
          </div>
          <div className="purchase-item-list">
            {items.map((item, index) => (
              <div className="purchase-item-card" key={index}>
                <div className="purchase-item-card-heading">
                  <b>Item {String(index + 1).padStart(2, "0")}</b>
                  {items.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove item ${index + 1}`}
                      onClick={() =>
                        setItems((current) =>
                          current.filter((_, row) => row !== index),
                        )
                      }
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
                <div className="purchase-fields purchase-item-fields">
                  <PurchaseField
                    label="Item UID / QR value"
                    value={item.itemUid}
                    onChange={(value) => updateItem(index, "itemUid", value)}
                    placeholder="FM-001"
                    required
                  />
                  <PurchaseField
                    label="SKU"
                    value={item.sku}
                    onChange={(value) => updateItem(index, "sku", value)}
                    placeholder="SKU-001"
                    required
                  />
                  <PurchaseField
                    label="Brand"
                    value={item.brand}
                    onChange={(value) => updateItem(index, "brand", value)}
                    placeholder="Brand"
                    required
                  />
                  <PurchaseField
                    label="Model"
                    value={item.model}
                    onChange={(value) => updateItem(index, "model", value)}
                    placeholder="Model"
                    required
                  />
                  <PurchaseField
                    label="Size"
                    value={item.size}
                    onChange={(value) => updateItem(index, "size", value)}
                    placeholder="42"
                    required
                  />
                  <PurchaseField
                    label="Color"
                    value={item.color}
                    onChange={(value) => updateItem(index, "color", value)}
                    placeholder="Black"
                    required
                  />
                  <PurchaseField
                    label="Condition grade"
                    value={item.conditionGrade}
                    onChange={(value) =>
                      updateItem(index, "conditionGrade", value)
                    }
                    placeholder="A"
                    required
                  />
                  <PurchaseField
                    label="Pair cost (PKR)"
                    type="number"
                    min="0"
                    value={item.unitCostPkr}
                    onChange={(value) =>
                      updateItem(index, "unitCostPkr", value)
                    }
                    placeholder="0"
                    required
                  />
                  <PurchaseField
                    label="Sale price (PKR)"
                    type="number"
                    min="0"
                    value={item.pricePkr}
                    onChange={(value) => updateItem(index, "pricePkr", value)}
                    placeholder="0"
                    required
                  />
                  <PurchaseField
                    label="Bin location"
                    value={item.binLocation}
                    onChange={(value) =>
                      updateItem(index, "binLocation", value)
                    }
                    placeholder="Optional"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="purchase-section purchase-cost-section">
          <div className="purchase-section-heading">
            <div>
              <span>03</span>
              <div>
                <h2>Landed costs</h2>
                <p>Freight and cleaning are distributed across this lot.</p>
              </div>
            </div>
          </div>
          <div className="purchase-fields purchase-cost-fields">
            <PurchaseField
              label="Freight & duty (PKR)"
              type="number"
              min="0"
              value={freightCost}
              onChange={setFreightCost}
              placeholder="0"
            />
            <PurchaseField
              label="Cleaning cost (PKR)"
              type="number"
              min="0"
              value={cleaningCost}
              onChange={setCleaningCost}
              placeholder="0"
            />
          </div>
          <div className="purchase-total-row">
            <span>Estimated lot cost</span>
            <b>{pkr(total)}</b>
          </div>
        </section>
        <footer className="purchase-submit-row">
          <span>Items are added to in-stock inventory when received.</span>
          <button
            type="submit"
            className="purchase-submit-button"
            disabled={saving}
          >
            {saving ? "Saving purchase…" : "Receive purchase lot"}
            <ArrowLeftRight size={15} />
          </button>
        </footer>
      </form>
      <section className="purchase-history">
        <div className="purchase-history-heading">
          <div>
            <h2>Received purchases</h2>
            <span>
              {records.length} serialized item{records.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
        <DataTable
          headers={[
            "ITEM UID",
            "SUPPLIER / INVOICE",
            "BRAND & MODEL",
            "SIZE",
            "GRADE",
            "LANDED COST",
          ]}
          rows={records.map((row) => [
            row.itemUid,
            `${row.supplier} · ${row.invoiceRef}`,
            `${row.brand} ${row.model}`,
            row.size,
            row.conditionGrade,
            pkr(row.unitCostPkr),
          ])}
        />
        {records.length === 0 && (
          <div className="empty-state">No purchases recorded yet.</div>
        )}
      </section>
    </div>
  );
}
function PurchaseField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required = false,
  min,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  min?: string;
}) {
  return (
    <label className="purchase-field">
      <span>
        {label}
        {required && <i aria-hidden="true">*</i>}
      </span>
      <input
        type={type}
        min={min}
        value={value}
        placeholder={placeholder}
        required={required}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
function PurchaseReturns({
  products,
  onAction,
}: {
  products: string[][];
  onAction: (message: string) => void;
}) {
  return (
    <div className="split-layout">
      <Card title="RETURN LINE ITEMS">
        <DataTable
          headers={[
            "ITEM UID",
            "BRAND & MODEL",
            "SIZE",
            "GRADE",
            "RETURN REASON",
          ]}
          rows={products
            .filter((row) => row[6] === "RETURNED")
            .slice(0, 3)
            .map((row) => [row[0], row[2], row[4], row[5], "Supplier claim"])}
        />
      </Card>
      <Card title="DEBIT NOTE & RETURN SUMMARY">
        <Field label="Supplier" value="" />
        <Field label="Original invoice" value="" />
        <p className="body-copy">No purchase return data has been added.</p>
      </Card>
    </div>
  );
}
function SalesReturns({ onAction }: { onAction: (message: string) => void }) {
  return (
    <div className="split-layout">
      <Card title="SCANNED ITEM & QC INSPECTION">
        <ScanBar />
        <Field label="Item UID" value="" />
        <Field
          label="Condition"
          value="Premium+ ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· inspected"
        />
        <div className="check-list">
          <label className="check-line">
            <input type="checkbox" />
            Sole and upper inspected
          </label>
          <label className="check-line">
            <input type="checkbox" />
            Original box and tags present
          </label>
        </div>
      </Card>
      <Card title="RETURN RESOLUTION & SETTLEMENT">
        <Field label="Customer" value="" />
        <Field label="Resolution" value="" />
        <p className="body-copy">No sales return has been selected.</p>
        <Button primary onClick={() => onAction("Sales return saved")}>
          Confirm return & issue credit
        </Button>
      </Card>
    </div>
  );
}
function Ledger({ onAction }: { onAction: (message: string) => void }) {
  return (
    <>
      <div className="toolbar">
        <label className="search-box">
          <Search size={16} />
          <input placeholder="Search item UID, reference, operatorÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¦" />
        </label>
        <select>
          <option>Movement type: All</option>
          <option>Purchase</option>
          <option>Sale</option>
          <option>Returns</option>
          <option>Adjustment</option>
        </select>
        <select>
          <option>Date: Today</option>
          <option>Last 7 days</option>
        </select>
      </div>
      <div className="table-panel">
        <div className="ledger-actions">
          {["All movements", "Purchase", "Sale", "Returns", "Adjustments"].map(
            (x, i) => (
              <button className={`pill ${i === 0 ? "active" : ""}`} key={x}>
                {x}
              </button>
            ),
          )}
          <span />
          <Button onClick={() => onAction("Ledger CSV export prepared")}>
            <ArrowDownToLine size={15} />
            Export ledger CSV
          </Button>
          <Button primary onClick={() => onAction("Cycle count audit started")}>
            New cycle count audit <kbd>F5</kbd>
          </Button>
        </div>
        <DataTable
          headers={[
            "TIMESTAMP",
            "ITEM UID",
            "MOVEMENT TYPE",
            "QTY DELTA",
            "REFERENCE ID",
            "BRAND & MODEL",
            "OPERATOR",
            "SYSTEM NOTES",
          ]}
          rows={ledger}
        />
        <TableFooter count={ledger.length} total={String(ledger.length)} />
      </div>
    </>
  );
}
function Hardware({ onAction }: { onAction: (message: string) => void }) {
  return (
    <>
      <div className="tab-bar">
        {[
          "Devices & hardware",
          "Database & cloud sync",
          "Staff roles & permissions",
          "Print profiles",
        ].map((x, i) => (
          <button className={i === 0 ? "active" : ""} key={x}>
            {x}
          </button>
        ))}
        <Button primary onClick={() => onAction("Settings saved")}>
          Save settings <kbd>F10</kbd>
        </Button>
      </div>
      <div className="split-layout">
        <Card title="QR / BARCODE SCANNER (USB HID)">
          <Status value="NOT CONFIGURED" />
          <p className="body-copy">
            Keyboard wedge ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â· auto-focused scan input
          </p>
          <Field label="Scan test box" value="Scan a test barcode or QR code" />
          <Button onClick={() => onAction("Scanner test ready")}>
            Test scan link
          </Button>
        </Card>
        <Card title="THERMAL RECEIPT PRINTER">
          <Status value="NOT CONFIGURED" />
          <Field label="Selected printer" value="" />
          <Button onClick={() => onAction("Test receipt sent")}>
            Print test receipt
          </Button>
        </Card>
        <Card title="LABEL / STICKER PRINTER">
          <Status value="NOT CONFIGURED" />
          <Field label="Selected printer" value="" />
        </Card>
        <Card title="DATABASE & OFFLINE QUEUE">
          <p className="body-copy">
            Connection details are loaded from backend/.env. Start the backend
            to check database connectivity.
          </p>
          <Button onClick={() => onAction("Sync started")}>Sync now</Button>
        </Card>
      </div>
      <div className="settings-footer">
        <span>No hardware diagnostic has been run.</span>
        <Button onClick={() => onAction("Default settings restored")}>
          Restore defaults
        </Button>
        <Button
          primary
          onClick={() => onAction("Settings saved; restart requested")}
        >
          Save changes & restart <kbd>F10</kbd>
        </Button>
      </div>
    </>
  );
}

function DataTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row[0]}-${index}`}>
              {row.map((cell, i) => (
                <td key={`${i}-${cell}`}>
                  {cell === "PURCHASE" ||
                  cell === "SALE" ||
                  cell.includes("RETURN") ||
                  cell === "ADJUSTMENT" ? (
                    <span
                      className={`movement movement-${cell.toLowerCase().replaceAll(" ", "-")}`}
                    >
                      {cell}
                    </span>
                  ) : (
                    cell
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
