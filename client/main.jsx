import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Login from './Login.jsx';
import Workspace from './WorkspacePage.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/workspace" element={<Workspace />} />
        <Route path="/workspace/proyek" element={<Workspace />} />
        <Route path="/workspace/task" element={<Workspace />} />
        <Route path="/workspace/:workspaceId" element={<Workspace />} />
        <Route path="/workspace/:workspaceId/projects/:projectId" element={<Workspace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
