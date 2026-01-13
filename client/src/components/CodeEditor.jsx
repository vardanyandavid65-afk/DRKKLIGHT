import React from 'react';
import Editor from '@monaco-editor/react';

const CodeEditor = ({ language, code, onChange }) => {
  const handleEditorChange = (value) => {
    onChange(value);
  };

  return (
    <div style={{ height: '100%', borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
      <Editor
        height="100%"
        defaultLanguage="javascript"
        language={language}
        value={code}
        theme="vs-dark"
        onChange={handleEditorChange}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          scrollBeyondLastLine: false,
          automaticLayout: true,
        }}
      />
    </div>
  );
};

export default CodeEditor;
