import { useState } from 'react';
import { NavLink } from 'react-router';
import Icon from './Icon.jsx';
import styles from './Sidebar.module.css';

const LINKS = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/characters', label: 'Characters', icon: 'body' },
  { to: '/relics', label: 'Relics', icon: 'doughnut' },
  { to: '/ships', label: 'Ships', icon: 'plane' },
  { to: '/queue', label: 'Farming Queue', short: 'Queue', icon: 'listCheck' },
  { to: '/crystals', label: 'Crystal Income', short: 'Crystals', icon: 'sketch' },
  { to: '/contact', label: 'Contact', icon: 'envelope' },
];

export default function Sidebar() {
  const [open, setOpen] = useState(false);

  return (
    <nav className={`${styles.sidebar} ${open ? styles.open : ''}`} aria-label="Main">
      <div className={styles.logo}>
        <Icon name="meta" className={styles.logoIcon} />
        <span>Farming Calculator</span>
      </div>
      <button
        type="button"
        className={styles.menuButton}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={open ? 'Collapse menu' : 'Expand menu'}
      >
        <Icon name="menu" />
      </button>
      <ul>
        {LINKS.map((link) => (
          <li key={link.to}>
            <NavLink to={link.to} end={link.to === '/'} className={styles.link}>
              <Icon name={link.icon} className={styles.linkIcon} />
              <span className={styles.label}>{link.label}</span>
              {link.short && <span className={styles.shortLabel}>{link.short}</span>}
            </NavLink>
            <span className={styles.tooltip} aria-hidden="true">
              {link.label}
            </span>
          </li>
        ))}
      </ul>
    </nav>
  );
}
