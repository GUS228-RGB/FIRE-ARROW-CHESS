# Publicar no GitHub

1. No GitHub, crie um repositório **vazio** (sem README, sem .gitignore, sem licença). Sugestão de nome: `maria-open`.
2. Na pasta do projeto:
   ```bash
   git init -b main
   # Só necessário se você extraiu o zip no Windows (o zip não carrega a permissão de execução):
   git add .
   git update-index --chmod=+x apps/chess/iniciar-linux.sh apps/server/iniciar-servidor-linux.sh apps/chess/android/gradlew
   git commit -m "MARIA OPEN 0.3.1"
   git remote add origin https://github.com/GUS228-RGB/MARIA-OPEN-CHESS-3.1.git   # já configurado neste zip
   git push -u origin main
   ```
3. Confira com `git status` antes do commit: não devem aparecer `*.db`, `logs/`, `node_modules/` nem `*.apk`.
4. Aba **Actions**: o workflow **Testes** roda sozinho. O job do Windows é experimental e pode falhar.
5. Para obter o APK sem Android Studio: Actions > **Android (APK de depuração)** > *Run workflow*. O APK sai em *Artifacts*. **Este workflow nunca foi executado**: se falhar, o log aponta o erro de compilação.
6. Ajustes recomendados no repositório:
   - O titular do `LICENSE` e o autor do commit estão como "Gustavo Henrique". O e-mail do commit é um marcador (`noreply@maria-open.invalid`): configure o seu com `git config user.email` e rode `git commit --amend --reset-author --no-edit`.
   - Settings > Code security > ative **Private vulnerability reporting** (a `SECURITY.md` depende disso).
   - Release opcional: tag `v0.3.1` com os zips por plataforma anexados.
