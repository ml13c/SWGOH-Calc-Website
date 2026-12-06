import FarmingCalculator from '../components/FarmingCalculator.jsx';
import styles from '../styles/Form.module.css';

export default function Characters() {
  return (
    <section className={styles.page}>
      <h3>Characters</h3>
      <FarmingCalculator combatType="character" />
    </section>
  );
}
