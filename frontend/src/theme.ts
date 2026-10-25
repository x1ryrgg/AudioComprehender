import type { ThemeConfig } from 'antd';

// Палитра: тёмно-синий, синий и белый; зелёный/жёлтый/красный только для оценок и статусов
export const colors = {
  navy: '#0A1A3F',
  navyLight: '#12285C',
  primary: '#2563EB',
  primaryLight: '#DBEAFE',
  bg: '#F3F6FC',
  text: '#0F172A',
  muted: '#64748B',
  good: '#16A34A',
  warn: '#D97706',
  bad: '#DC2626',
};

export const theme: ThemeConfig = {
  token: {
    colorPrimary: colors.primary,
    colorInfo: colors.primary,
    colorTextBase: colors.text,
    colorBgLayout: colors.bg,
    borderRadius: 10,
    fontFamily:
      "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
  components: {
    Layout: {
      siderBg: colors.navy,
      headerBg: '#FFFFFF',
      bodyBg: colors.bg,
    },
    Menu: {
      darkItemBg: colors.navy,
      darkSubMenuItemBg: colors.navy,
      darkItemSelectedBg: colors.primary,
      darkItemHoverBg: colors.navyLight,
    },
    Card: {
      headerFontSize: 16,
    },
    Table: {
      headerBg: '#EEF3FC',
    },
  },
};
