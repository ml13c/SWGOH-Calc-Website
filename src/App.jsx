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
import Queue from './pages/Queue.jsx';
import Relics from './pages/Relics.jsx';
import Ships from './pages/Ships.jsx';
import { formatDate } from './format.js';

// Store info (farming.json) mostly dates from the 2023 site; entries added later carry
// their own `checked` date. Energy nodes come from game data (meta.dataUpdated).
const latestUnitCheck = Object.values(farming.units)
  .map((unit) => unit.checked)
  .filter((date) => date && date > farming.checked)
  .sort()
  .at(-1);

export default function App() {
  return (
    <>
      <Starfield />
      <Sidebar />
      <main className={styles.main}>
        <h1>SWGOH Farming Calculator</h1>
        <p>
          Game data updated: {formatDate(meta.dataUpdated)} · Store info checked: {formatDate(farming.checked)}
          {latestUnitCheck && ` (newer units: ${formatDate(latestUnitCheck)})`}
        </p>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/characters/:unitKey?" element={<Characters />} />
          <Route path="/relics" element={<Relics />} />
          <Route path="/ships/:unitKey?" element={<Ships />} />
          <Route path="/queue" element={<Queue />} />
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
