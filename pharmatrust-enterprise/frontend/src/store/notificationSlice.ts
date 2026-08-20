import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
}

interface NotificationState {
  list: Notification[];
  unreadCount: number;
}

const initialState: NotificationState = { list: [], unreadCount: 0 };

const notificationSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    addNotification(state, action: PayloadAction<Omit<Notification, 'id' | 'read'>>) {
      const notif = { ...action.payload, id: Date.now().toString(), read: false };
      state.list.unshift(notif);
      state.unreadCount += 1;
      if (state.list.length > 50) state.list.pop();
    },
    markAllRead(state) {
      state.list.forEach(n => { n.read = true; });
      state.unreadCount = 0;
    },
    clearAll(state) {
      state.list = [];
      state.unreadCount = 0;
    },
  },
});

export const { addNotification, markAllRead, clearAll } = notificationSlice.actions;
export default notificationSlice.reducer;
