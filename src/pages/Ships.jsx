import FarmingCalculator from '../components/FarmingCalculator.jsx';
import styles from '../styles/Form.module.css';

export default function Ships() {
  return (
    <section className={styles.page}>
      <h4>Ships</h4>
      <FarmingCalculator combatType="ship" />
    </section>
  );
}
