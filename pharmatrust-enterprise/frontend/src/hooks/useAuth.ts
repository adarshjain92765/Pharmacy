import { useSelector, useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { RootState } from '../store';
import { setCredentials, clearCredentials } from '../store/authSlice';
import { useLoginMutation, useRegisterMutation } from '../api/api';
import toast from 'react-hot-toast';

export function useAuth() {
  const dispatch  = useDispatch();
  const navigate  = useNavigate();
  const { user, token, isLoading, error } = useSelector((s: RootState) => s.auth);
  const [loginMutation]    = useLoginMutation();
  const [registerMutation] = useRegisterMutation();

  const login = async (email: string, password: string, totpCode?: string) => {
    const res = await loginMutation({ email, password, totpCode }).unwrap();
    if (res.mfaRequired) return { mfaRequired: true };
    dispatch(setCredentials({ user: res.user, token: res.accessToken }));
    navigate('/dashboard');
    toast.success(`Welcome back, ${res.user.name}!`);
    return res;
  };

  const register = async (data: any) => {
    const res = await registerMutation(data).unwrap();
    dispatch(setCredentials({ user: res.user, token: res.accessToken }));
    navigate('/dashboard');
    toast.success('Account created successfully!');
    return res;
  };

  const logout = () => {
    dispatch(clearCredentials());
    navigate('/login');
    toast.success('Logged out');
  };

  return {
    user, token, isLoading, error,
    isAuthenticated: !!token && !!user,
    role: user?.role,
    mspId: user?.mspId,
    login, register, logout,
  };
}
