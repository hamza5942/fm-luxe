'use client';

import DesktopApp from './desktop/App';
import { installAdminBridge } from './admin-bridge';
import './desktop/styles.css';
import './sale-layout.css';

export default function AdminApp() {
  installAdminBridge();
  return <DesktopApp />;
}
