import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EchoLab — 可编程 Webhook 调试与 Mock 平台',
  description:
    'EchoLab 提供 Webhook 接收、SSE 实时观测、可编程 Mock 规则、请求重放与审计能力。',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
