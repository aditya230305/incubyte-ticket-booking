const api = process.env.TICKET_API_URL || 'http://127.0.0.1:8000'

export default {
  output: 'standalone',
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${api}/api/:path*` },
      { source: '/healthz', destination: `${api}/healthz` },
    ]
  },
}
