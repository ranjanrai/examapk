
## Build APK online with GitHub Actions

1. Create a new GitHub repository.
2. Upload/extract this entire project into the repository.
3. Push to the `main` branch.
4. Open the repository's **Actions** tab.
5. Select **Build Android APK**.
6. Click **Run workflow**.
7. When the workflow finishes successfully, open the workflow run.
8. Download the artifact named **MCQ-Exam-Android-APK**.

The workflow uses a GitHub-hosted Ubuntu runner, installs Node dependencies, synchronizes Capacitor, builds the Android debug APK with Gradle, and uploads the APK as a workflow artifact.
