import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import RequireAuth from './components/RequireAuth'
import Login from './pages/Login'
import Profile from './pages/Profile'
import ProfileUser from './pages/ProfileUser'
import Ranking from './pages/Ranking.tsx'
import Friends from './pages/Friends'
import UsersList from './pages/Users'
import Signup from './pages/Signup'
import Lobby from './pages/Lobby'
import Room from './pages/Room'
import Arena from './pages/Arena'

// Déclare les routes accessibles et applique le fond commun de l'application. Donc sert juste a changer l'affichage
export default function App() {
  return (
    <div className="min-h-screen pb-6  bg-[url('/charizardExTgc.jpeg')] bg-cover bg-center bg-black/10 bg-blend-multiply text-white">
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={
          <RequireAuth>
            <Lobby />
          </RequireAuth>} />
        <Route path="/arena" element={
          <RequireAuth>
            <Arena />
          </RequireAuth>} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/profile" element={
          <RequireAuth>
            <Profile />
          </RequireAuth>}/>
        <Route path="/users/:id" element={
          <RequireAuth>
            <ProfileUser />
          </RequireAuth>}/>
        <Route path="/ranking" element={
          <RequireAuth>
            <Ranking />
          </RequireAuth>}/>
        <Route path="/friends" element={
          <RequireAuth>
            <Friends />
          </RequireAuth>}/>
        <Route path="/users" element={
          <RequireAuth>
            <UsersList />
          </RequireAuth>}/>
        <Route path="/room" element={
          <RequireAuth>
            <Room />
          </RequireAuth>}/>
        <Route path="*" element={<p>Page introuvable</p>} />
      </Route>
    </Routes>
    </div>
  )
}