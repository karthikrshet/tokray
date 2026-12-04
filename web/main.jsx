import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';

const el = document.getElementById('tokray-data');
const data = JSON.parse(el ? el.textContent : '{}');
createRoot(document.getElementById('root')).render(<App data={data} />);
