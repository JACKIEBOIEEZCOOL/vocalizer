import { createRoot } from 'react-dom/client'
import '../app/globals.css'
import Home from '../app/home'
import Classroom from '../app/class/page'
import Demo from '../app/demo/page'

const Page = location.pathname === '/' ? Home : /^\/demo\/?$/.test(location.pathname) ? Demo : Classroom
createRoot(document.getElementById('root')).render(<Page />)
