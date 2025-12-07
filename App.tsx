import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import DisplayView from './components/views/DisplayView';
import OperatorView from './components/views/OperatorView';
import TestView from './components/views/TestView';

const App: React.FC = () => {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<DisplayView />} />
        <Route path="/operator" element={<OperatorView />} />
        <Route path="/test" element={<TestView />} />
      </Routes>
    </Router>
  );
};

export default App;