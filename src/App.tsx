import { Routes, Route } from 'react-router'
import Home from './pages/Home'
import Baby from './pages/Baby'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      {/* Baby Play: a gentle toy for the littlest ones (src/baby/) */}
      <Route path="/baby" element={<Baby />} />
    </Routes>
  )
}
