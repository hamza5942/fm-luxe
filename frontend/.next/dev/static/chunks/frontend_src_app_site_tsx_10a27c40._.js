(globalThis.TURBOPACK || (globalThis.TURBOPACK = [])).push([typeof document === "object" ? document.currentScript : undefined,
"[project]/frontend/src/app/site.tsx [app-client] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "API",
    ()=>API,
    "Badge",
    ()=>Badge,
    "Card",
    ()=>Card,
    "Countdown",
    ()=>Countdown,
    "ProductPhoto",
    ()=>ProductPhoto,
    "SUPPORT_URL",
    ()=>SUPPORT_URL,
    "SiteShell",
    ()=>SiteShell,
    "money",
    ()=>money,
    "useStore",
    ()=>useStore
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$polyfills$2f$process$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = /*#__PURE__*/ __turbopack_context__.i("[project]/node_modules/next/dist/build/polyfills/process.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/app-dir/link.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature(), _s1 = __turbopack_context__.k.signature(), _s2 = __turbopack_context__.k.signature();
'use client';
;
;
const API = (__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$polyfills$2f$process$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"].env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:4100').replace(/\/$/, '');
const supportNumber = (__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$build$2f$polyfills$2f$process$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"].env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '');
const SUPPORT_URL = supportNumber ? `https://wa.me/${supportNumber}` : '/info#contact';
const StoreContext = /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["createContext"])({
    items: [],
    holds: [],
    coupon: null,
    applyCoupon: async ()=>{},
    removeCoupon: ()=>{},
    clearBag: ()=>{},
    remove: ()=>{},
    add: async ()=>{},
    refresh: ()=>{}
});
const useStore = ()=>{
    _s();
    return (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useContext"])(StoreContext);
};
_s(useStore, "gDsCjeeItUuvgOWf1v4qoK9RF6k=");
const money = (value)=>`PKR ${new Intl.NumberFormat('en-PK', {
        maximumFractionDigits: 0
    }).format(value || 0)}`;
function SiteShell({ children }) {
    _s1();
    const [items, setItems] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])([]);
    const [holds, setHolds] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])([]);
    const [coupon, setCoupon] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(null);
    const [ready, setReady] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(false);
    const refresh = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "SiteShell.useCallback[refresh]": ()=>{
            fetch(`${API}/api/public/catalog`).then({
                "SiteShell.useCallback[refresh]": (r)=>{
                    if (!r.ok) throw new Error();
                    return r.json();
                }
            }["SiteShell.useCallback[refresh]"]).then(setItems).catch({
                "SiteShell.useCallback[refresh]": ()=>setItems([])
            }["SiteShell.useCallback[refresh]"]);
        }
    }["SiteShell.useCallback[refresh]"], []);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "SiteShell.useEffect": ()=>{
            try {
                setHolds(JSON.parse(localStorage.getItem('fm-holds') || '[]'));
                setCoupon(JSON.parse(localStorage.getItem('fm-coupon') || 'null'));
            } catch  {}
            setReady(true);
            refresh();
            const timer = setInterval(refresh, 45000);
            const socket = new WebSocket(`${API.replace(/^http/, 'ws')}/ws/stock`);
            socket.onmessage = ({
                "SiteShell.useEffect": (e)=>{
                    try {
                        const v = JSON.parse(String(e.data));
                        if (v.itemUid && v.status) setItems({
                            "SiteShell.useEffect": (old)=>old.map({
                                    "SiteShell.useEffect": (i)=>i.itemUid === v.itemUid ? {
                                            ...i,
                                            status: v.status
                                        } : i
                                }["SiteShell.useEffect"])
                        }["SiteShell.useEffect"]);
                        if (v.type === 'item:status_changed') setItems({
                            "SiteShell.useEffect": (old)=>old.map({
                                    "SiteShell.useEffect": (i)=>i.itemUid === v.itemUid ? {
                                            ...i,
                                            status: v.status
                                        } : i
                                }["SiteShell.useEffect"])
                        }["SiteShell.useEffect"]);
                        if (v.type === 'order:created') window.dispatchEvent(new CustomEvent('fm:order-created', {
                            detail: v
                        }));
                    } catch  {}
                }
            })["SiteShell.useEffect"];
            return ({
                "SiteShell.useEffect": ()=>{
                    clearInterval(timer);
                    socket.close();
                }
            })["SiteShell.useEffect"];
        }
    }["SiteShell.useEffect"], [
        refresh
    ]);
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "SiteShell.useEffect": ()=>{
            if (ready) {
                localStorage.setItem('fm-holds', JSON.stringify(holds));
                localStorage.setItem('fm-coupon', JSON.stringify(coupon));
            }
        }
    }["SiteShell.useEffect"], [
        holds,
        coupon,
        ready
    ]);
    const remove = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "SiteShell.useCallback[remove]": (token)=>{
            setHolds({
                "SiteShell.useCallback[remove]": (old)=>old.filter({
                        "SiteShell.useCallback[remove]": (h)=>h.token !== token
                    }["SiteShell.useCallback[remove]"])
            }["SiteShell.useCallback[remove]"]);
            fetch(`${API}/api/store/reservations/${token}`, {
                method: 'DELETE'
            }).catch({
                "SiteShell.useCallback[remove]": ()=>{}
            }["SiteShell.useCallback[remove]"]);
        }
    }["SiteShell.useCallback[remove]"], []);
    const add = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "SiteShell.useCallback[add]": async (item)=>{
            const r = await fetch(`${API}/api/store/reservations`, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json'
                },
                body: JSON.stringify({
                    itemUid: item.itemUid
                })
            });
            const data = await r.json();
            if (!r.ok) throw new Error(data.message || 'This pair is no longer available.');
            setHolds({
                "SiteShell.useCallback[add]": (old)=>[
                        ...old.filter({
                            "SiteShell.useCallback[add]": (h)=>h.item.itemUid !== item.itemUid
                        }["SiteShell.useCallback[add]"]),
                        {
                            item: {
                                ...item,
                                status: 'RESERVED'
                            },
                            token: data.token,
                            expiresAt: new Date(data.expiresAt).getTime()
                        }
                    ]
            }["SiteShell.useCallback[add]"]);
            setItems({
                "SiteShell.useCallback[add]": (old)=>old.map({
                        "SiteShell.useCallback[add]": (i)=>i.itemUid === item.itemUid ? {
                                ...i,
                                status: 'RESERVED'
                            } : i
                    }["SiteShell.useCallback[add]"])
            }["SiteShell.useCallback[add]"]);
        }
    }["SiteShell.useCallback[add]"], []);
    const applyCoupon = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "SiteShell.useCallback[applyCoupon]": async (code, subtotal)=>{
            const r = await fetch(`${API}/api/store/coupons/validate`, {
                method: 'POST',
                headers: {
                    'content-type': 'application/json'
                },
                body: JSON.stringify({
                    code,
                    subtotalPkr: subtotal
                })
            });
            const data = await r.json();
            if (!r.ok) throw new Error(data.error || 'COUPON_INVALID');
            setCoupon({
                code: data.code,
                discountPercent: data.discountPercent
            });
        }
    }["SiteShell.useCallback[applyCoupon]"], []);
    const removeCoupon = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "SiteShell.useCallback[removeCoupon]": ()=>setCoupon(null)
    }["SiteShell.useCallback[removeCoupon]"], []);
    const clearBag = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useCallback"])({
        "SiteShell.useCallback[clearBag]": ()=>{
            setHolds([]);
            setCoupon(null);
        }
    }["SiteShell.useCallback[clearBag]"], []);
    const value = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useMemo"])({
        "SiteShell.useMemo[value]": ()=>({
                items,
                holds,
                coupon,
                applyCoupon,
                removeCoupon,
                clearBag,
                remove,
                add,
                refresh
            })
    }["SiteShell.useMemo[value]"], [
        items,
        holds,
        coupon,
        applyCoupon,
        removeCoupon,
        clearBag,
        remove,
        add,
        refresh
    ]);
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(StoreContext.Provider, {
        value: value,
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("header", {
                className: "nav",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                        href: "/",
                        className: "logo",
                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("img", {
                            src: "/logo.png",
                            alt: "FM Luxe"
                        }, void 0, false, {
                            fileName: "[project]/frontend/src/app/site.tsx",
                            lineNumber: 28,
                            columnNumber: 103
                        }, this)
                    }, void 0, false, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 28,
                        columnNumber: 71
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("nav", {
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                href: "/shop",
                                children: "Shop"
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 152
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                href: "/shop?sort=new",
                                children: "New Drops"
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 182
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                href: "/info#grading",
                                children: "Size Guide"
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 226
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                href: "/info",
                                children: "Info"
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 270
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                href: "/info#contact",
                                children: "Contact"
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 300
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 28,
                        columnNumber: 147
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "navtools",
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("form", {
                                action: "/shop",
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("input", {
                                    name: "q",
                                    "aria-label": "Search footwear",
                                    placeholder: "⌕  Search"
                                }, void 0, false, {
                                    fileName: "[project]/frontend/src/app/site.tsx",
                                    lineNumber: 28,
                                    columnNumber: 394
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 373
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                "aria-label": "Account",
                                href: "/info#contact",
                                children: "♙"
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 472
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                "aria-label": "Shopping bag",
                                className: "bag-link",
                                href: "/cart",
                                children: [
                                    "♧ ",
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("b", {
                                        children: holds.length
                                    }, void 0, false, {
                                        fileName: "[project]/frontend/src/app/site.tsx",
                                        lineNumber: 28,
                                        columnNumber: 596
                                    }, this)
                                ]
                            }, void 0, true, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 528
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 28,
                        columnNumber: 347
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("button", {
                        className: "menu-toggle",
                        "aria-label": "Menu",
                        onClick: ()=>document.querySelector('.nav nav')?.classList.toggle('nav-open'),
                        children: "☰"
                    }, void 0, false, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 28,
                        columnNumber: 630
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/frontend/src/app/site.tsx",
                lineNumber: 28,
                columnNumber: 47
            }, this),
            children,
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("footer", {
                className: "footer",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                        href: "/",
                        className: "footer-logo",
                        children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("img", {
                            src: "/logo.png",
                            alt: "FM Luxe"
                        }, void 0, false, {
                            fileName: "[project]/frontend/src/app/site.tsx",
                            lineNumber: 28,
                            columnNumber: 854
                        }, this)
                    }, void 0, false, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 28,
                        columnNumber: 815
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                        children: "One of one. Carefully curated. Lahore, Pakistan."
                    }, void 0, false, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 28,
                        columnNumber: 898
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                href: "/shop",
                                children: "Shop the collection"
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 958
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                href: "/info",
                                children: "Policies & contact"
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 1003
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                children: [
                                    "© ",
                                    new Date().getFullYear(),
                                    " FM Luxe"
                                ]
                            }, void 0, true, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 28,
                                columnNumber: 1047
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 28,
                        columnNumber: 953
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/frontend/src/app/site.tsx",
                lineNumber: 28,
                columnNumber: 788
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/frontend/src/app/site.tsx",
        lineNumber: 28,
        columnNumber: 10
    }, this);
}
_s1(SiteShell, "16oRzVT3OizQ/7br4IIcNfqAlCw=");
_c = SiteShell;
function ProductPhoto({ item, index = 0 }) {
    const src = item?.imageUrls?.[index] || item?.imageUrls?.[0];
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        className: `product-photo photo-${index % 4}`,
        role: "img",
        "aria-label": `${item?.brand || 'Curated'} ${item?.model || 'footwear'} studio view`,
        children: src ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("img", {
            className: "catalog-image",
            src: src,
            alt: `${item?.brand || ''} ${item?.model || 'footwear'} view ${index + 1}`
        }, void 0, false, {
            fileName: "[project]/frontend/src/app/site.tsx",
            lineNumber: 31,
            columnNumber: 286
        }, this) : /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["Fragment"], {
            children: [
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                    className: "photo-kicker",
                    children: "FM LUXE · CURATED"
                }, void 0, false, {
                    fileName: "[project]/frontend/src/app/site.tsx",
                    lineNumber: 31,
                    columnNumber: 401
                }, this),
                /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                    className: "shoe-shape",
                    children: [
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("i", {}, void 0, false, {
                            fileName: "[project]/frontend/src/app/site.tsx",
                            lineNumber: 31,
                            columnNumber: 484
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("b", {}, void 0, false, {
                            fileName: "[project]/frontend/src/app/site.tsx",
                            lineNumber: 31,
                            columnNumber: 488
                        }, this),
                        /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("em", {}, void 0, false, {
                            fileName: "[project]/frontend/src/app/site.tsx",
                            lineNumber: 31,
                            columnNumber: 492
                        }, this)
                    ]
                }, void 0, true, {
                    fileName: "[project]/frontend/src/app/site.tsx",
                    lineNumber: 31,
                    columnNumber: 456
                }, this)
            ]
        }, void 0, true)
    }, void 0, false, {
        fileName: "[project]/frontend/src/app/site.tsx",
        lineNumber: 31,
        columnNumber: 140
    }, this);
}
_c1 = ProductPhoto;
function Badge({ status }) {
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
        className: `badge ${status.toLowerCase()}`,
        children: status === 'IN_STOCK' ? 'IN STOCK' : status
    }, void 0, false, {
        fileName: "[project]/frontend/src/app/site.tsx",
        lineNumber: 32,
        columnNumber: 66
    }, this);
}
_c2 = Badge;
function Card({ item }) {
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("article", {
        className: "product-card",
        children: [
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                href: `/product/${encodeURIComponent(item.itemUid)}`,
                className: "card-photo",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(ProductPhoto, {
                        item: item
                    }, void 0, false, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 33,
                        columnNumber: 168
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(Badge, {
                        status: item.status
                    }, void 0, false, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 33,
                        columnNumber: 195
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/frontend/src/app/site.tsx",
                lineNumber: 33,
                columnNumber: 85
            }, this),
            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: "card-meta",
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        children: [
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                className: "eyebrow",
                                children: item.brand
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 33,
                                columnNumber: 263
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("h3", {
                                children: /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                                    href: `/product/${encodeURIComponent(item.itemUid)}`,
                                    children: item.model
                                }, void 0, false, {
                                    fileName: "[project]/frontend/src/app/site.tsx",
                                    lineNumber: 33,
                                    columnNumber: 312
                                }, this)
                            }, void 0, false, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 33,
                                columnNumber: 308
                            }, this),
                            /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                                children: [
                                    "EUR ",
                                    item.size,
                                    " ",
                                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("span", {
                                        children: "·"
                                    }, void 0, false, {
                                        fileName: "[project]/frontend/src/app/site.tsx",
                                        lineNumber: 33,
                                        columnNumber: 415
                                    }, this),
                                    " Grade ",
                                    item.conditionGrade || 'A'
                                ]
                            }, void 0, true, {
                                fileName: "[project]/frontend/src/app/site.tsx",
                                lineNumber: 33,
                                columnNumber: 396
                            }, this)
                        ]
                    }, void 0, true, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 33,
                        columnNumber: 258
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("strong", {
                        children: money(item.pricePkr)
                    }, void 0, false, {
                        fileName: "[project]/frontend/src/app/site.tsx",
                        lineNumber: 33,
                        columnNumber: 472
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/frontend/src/app/site.tsx",
                lineNumber: 33,
                columnNumber: 231
            }, this)
        ]
    }, void 0, true, {
        fileName: "[project]/frontend/src/app/site.tsx",
        lineNumber: 33,
        columnNumber: 51
    }, this);
}
_c3 = Card;
function Countdown({ until }) {
    _s2();
    const [now, setNow] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(Date.now());
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "Countdown.useEffect": ()=>{
            const id = setInterval({
                "Countdown.useEffect.id": ()=>setNow(Date.now())
            }["Countdown.useEffect.id"], 1000);
            return ({
                "Countdown.useEffect": ()=>clearInterval(id)
            })["Countdown.useEffect"];
        }
    }["Countdown.useEffect"], []);
    const seconds = Math.max(0, Math.floor((until - now) / 1000));
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("b", {
        children: [
            String(Math.floor(seconds / 60)).padStart(2, '0'),
            ":",
            String(seconds % 60).padStart(2, '0')
        ]
    }, void 0, true, {
        fileName: "[project]/frontend/src/app/site.tsx",
        lineNumber: 34,
        columnNumber: 254
    }, this);
}
_s2(Countdown, "rWt7hBRl+kBpqd7S02B6z/zbhz8=");
_c4 = Countdown;
var _c, _c1, _c2, _c3, _c4;
__turbopack_context__.k.register(_c, "SiteShell");
__turbopack_context__.k.register(_c1, "ProductPhoto");
__turbopack_context__.k.register(_c2, "Badge");
__turbopack_context__.k.register(_c3, "Card");
__turbopack_context__.k.register(_c4, "Countdown");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),
]);

//# sourceMappingURL=frontend_src_app_site_tsx_10a27c40._.js.map