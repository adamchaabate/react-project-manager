# React Project Manager (Electron + React + Redux Toolkit)

## Lancer l'application

```bash
npm install
npm run dev      # mode développement (Vite + Electron)
npm start        # build + Electron en mode "production"
```

Prérequis : Node.js 20.19+ ou 22.12+.

## Utilisation
1. **Choose folder** : choisir le dossier qui contient vos projets React.
2. **New project** : saisir un nom, puis Create (Vite + React + Redux Toolkit).
3. **Run** : lance `npm run dev` et ouvre le navigateur par défaut.

## Où se trouve le code "PC" ?
Tout est dans `electron/main.js`. Cherchez les tags `[FS]`, `[DIALOG]`, `[CMD]`, `[BROWSER]`.
`electron/preload.js` est le pont sécurisé entre l'interface React et `main.js`.
