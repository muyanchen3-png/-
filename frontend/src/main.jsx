import { StrictMode, Component } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';

class RootErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, fontFamily: 'system-ui, sans-serif', maxWidth: 720, margin: '0 auto' }}>
          <h1 style={{ color: '#b71c1c' }}>页面加载出错</h1>
          <p style={{ color: '#444' }}>请打开浏览器开发者工具 (F12) → Console 查看完整堆栈。</p>
          <pre
            style={{
              whiteSpace: 'pre-wrap',
              background: '#ffebee',
              padding: 16,
              borderRadius: 8,
              fontSize: 13,
            }}
          >
            {this.state.error?.message || String(this.state.error)}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}

const el = document.getElementById('root');
if (!el) {
  throw new Error('找不到 #root，请检查 index.html');
}

createRoot(el).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </StrictMode>,
);
