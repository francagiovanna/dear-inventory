import { Link } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'

const Svg = ({ children }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
)

// RF-02 / RN-05: não existe autocadastro. Contas são criadas somente pelo administrador
// (tela Usuários), então esta página apenas orienta quem ainda não tem acesso.
export default function Cadastro() {
  return (
    <AuthLayout>
      <div className="login-card" style={{ textAlign: 'center' }}>
        <div className="login-ok">
          <Svg>
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </Svg>
        </div>

        <h1>Como obter acesso</h1>

        <p className="sub" style={{ marginBottom: 28 }}>
          As contas do DEAR Inventory são criadas somente pelo administrador do sistema.
          Fale com ele para receber seu login, sua senha inicial e seu perfil de acesso.
        </p>

        <Link to="/login" className="btn login-btn">
          Voltar para o login
        </Link>
      </div>
    </AuthLayout>
  )
}
