import { OPERATORS } from './data/operators';
import { SANDBOX_STAGE } from './data/stages';
import { BattleView } from './ui/BattleView';

export function App() {
  const squadIds = OPERATORS.map((op) => op.id);
  return <BattleView stage={SANDBOX_STAGE} squadIds={squadIds} />;
}

export default App;
