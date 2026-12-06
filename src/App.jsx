import { Navigate, Route, Routes } from 'react-router';
import styles from './App.module.css';
import Sidebar from './components/Sidebar.jsx';
import Starfield from './components/Starfield.jsx';
import farming from './data/farming.json';
import meta from './data/meta.json';
import Characters from './pages/Characters.jsx';
import Contact from './pages/Contact.jsx';
import Crystals from './pages/Crystals.jsx';
import Home from './pages/Home.jsx';
import Relics from './pages/Relics.jsx';
import Ships from './pages/Ships.jsx';

/** "2023-11-27" -> "11/27/2023", without going through Date (no time-zone shifts). */
function formatDate(isoDate) {
  const [year, month, day] = isoDate.split('-');
  return `${month}/${day}/${year}`;
}

export default function App() {
  return (
    <>
      <Starfield />
      <Sidebar />
      <main className={styles.main}>
        <h1>SWGOH Farming Calculator</h1>
        <p>
          Data updated: {formatDate(meta.dataUpdated)} · Farm locations last checked: {formatDate(farming.checked)}
        </p>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/characters" element={<Characters />} />
          <Route path="/relics" element={<Relics />} />
          <Route path="/ships" element={<Ships />} />
          <Route path="/crystals" element={<Crystals />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <footer className={styles.footer}>
          <p>
            Star Wars Galaxy of Heroes Farming Calculator is a fan project and is not affiliated with EA, EA
            Capital Games, Disney or Lucasfilm LTD.
          </p>
        </footer>
      </main>
    </>
  );
}
