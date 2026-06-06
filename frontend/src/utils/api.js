import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  timeout: 30000
})

// Auto-attach stored token
const token = localStorage.getItem('cw_token')
if (token) api.defaults.headers.common['Authorization'] = `Bearer ${token}`

// Response interceptor — extract error messages
api.interceptors.response.use(
  r => r,
  err => {
    const msg =
      err.response?.data?.error ||
      err.response?.data?.errors?.[0]?.msg ||
      err.message ||
      'Something went wrong'
    return Promise.reject(new Error(msg))
  }
)

export default api
