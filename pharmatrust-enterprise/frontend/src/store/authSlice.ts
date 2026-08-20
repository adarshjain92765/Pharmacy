import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface UserInfo {
  id: string;
  name: string;
  email: string;
  role: string;
  mspId: string;
  organisationName: string | null;
  mfaEnabled: boolean;
}

interface AuthState {
  user: UserInfo | null;
  token: string | null;
  isLoading: boolean;
  error: string | null;
}

const stored = localStorage.getItem('pt_user');
const storedToken = localStorage.getItem('pt_token');

const initialState: AuthState = {
  user: stored ? JSON.parse(stored) : null,
  token: storedToken,
  isLoading: false,
  error: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action: PayloadAction<{ user: UserInfo; token: string }>) {
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.error = null;
      localStorage.setItem('pt_user', JSON.stringify(action.payload.user));
      localStorage.setItem('pt_token', action.payload.token);
    },
    clearCredentials(state) {
      state.user = null;
      state.token = null;
      localStorage.removeItem('pt_user');
      localStorage.removeItem('pt_token');
    },
    setLoading(state, action: PayloadAction<boolean>) {
      state.isLoading = action.payload;
    },
    setError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
    },
  },
});

export const { setCredentials, clearCredentials, setLoading, setError } = authSlice.actions;
export default authSlice.reducer;
