import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { loginAdmin, loginUser, logoutUser, registerAdmin, registerUser, updateProfile as updateProfileApi, uploadAvatarApi, removeAvatarApi } from '../api/auth.api'
import { getAccessToken, getRefreshToken, getStoredUser, persistSession, refreshSessionApi, setStoredUser } from '../api/client'
import { invalidateClientCache } from '../api/apiCache'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const cachedUser = getStoredUser()
    return cachedUser && (getAccessToken() || getRefreshToken()) ? cachedUser : null
  })
  const [loading, setLoading] = useState(() => {
    const cachedUser = getStoredUser()
    return !(cachedUser && (getAccessToken() || getRefreshToken()))
  })

  const applySession = useCallback((session) => {
    persistSession(session)
    setUser(session?.user || null)
  }, [])

  useEffect(() => {
    let active = true
    refreshSessionApi().then((session) => {
      if (active) applySession(session)
    }).catch(() => {
      if (active) applySession(null)
    }).finally(() => active && setLoading(false))

    const refreshed = (event) => {
      if (!active) return
      if (event.detail?.user) setUser(event.detail.user)
    }
    const expired = () => active && applySession(null)
    window.addEventListener('hexa:session-refreshed', refreshed)
    window.addEventListener('hexa:session-expired', expired)
    return () => {
      active = false
      window.removeEventListener('hexa:session-refreshed', refreshed)
      window.removeEventListener('hexa:session-expired', expired)
    }
  }, [applySession])

  const login = async (payload) => { const session = await loginUser(payload); applySession(session); return session }
  const register = async (payload) => {
    const res = await registerUser(payload)
    if (res?.data?.accessToken) {
      applySession(res.data)
    }
    return res
  }
  const adminRegister = async (payload) => { const session = await registerAdmin(payload); applySession(session); return session }
  const adminLogin = async (payload) => {
    const session = await loginAdmin(payload)
    if (!session?.requires2FA && session?.accessToken) {
      applySession(session)
    }
    return session
  }
  const logout = async () => { try { await logoutUser() } finally { applySession(null); invalidateClientCache('/engagement/') } }
  const updateProfile = async (payload) => { const next = await updateProfileApi(payload); setStoredUser(next); setUser(next); return next }
  const uploadAvatar = async (file) => { const next = await uploadAvatarApi(file); setStoredUser(next); setUser(next); return next }
  const removeAvatar = async () => { const next = await removeAvatarApi(); setStoredUser(next); setUser(next); return next }

  const value = { user, loading, isAuthenticated: Boolean(user), isAdmin: user?.role === 'admin', login, register, adminRegister, adminLogin, logout, updateProfile, uploadAvatar, removeAvatar, setUser }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
