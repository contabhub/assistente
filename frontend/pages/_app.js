import '../styles/globals.css'
import { useAuth } from '../utils/auth'
import Head from 'next/head'
import Layout from '../components/layout/Layout'

export default function App({ Component, pageProps }) {
  const auth = useAuth()

  return (
    <div>
      <Head>
        <title>Jarvis - Assistente Inteligente</title>
        <link rel="icon" href="/favicon.ico" type="image/x-icon" />
      </Head>
      <Layout auth={auth}>
      <Component {...pageProps} auth={auth} />
      </Layout>
    </div>
  )
}

