# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

## Push notifications and EAS builds

Remote push notifications need Firebase Cloud Messaging credentials and a development or preview build; Expo Go does not support remote push on Android. The EAS project ID and build profiles are configured in `app.json` and `eas.json`.

1. Sign in with `npx eas-cli@latest login`.
2. Create a Firebase Android app with package ID `com.tixo.mobile` and download its `google-services.json`. For EAS builds, upload it as the `GOOGLE_SERVICES_JSON` file environment variable; for local builds, set `GOOGLE_SERVICES_JSON` to the file path. Keep the file out of Git.
3. Add the Firebase service account key as the project's FCM V1 credential in EAS. See [Expo's FCM V1 setup](https://docs.expo.dev/push-notifications/fcm-credentials/).
4. Build for Android with `npx eas-cli@latest build --platform android --profile development` (use `ios` for iOS).
5. Install the new build on a device, then run `npx expo start` and enable push from Tixo's Notifications screen.

Use the `preview` profile for an installable Android APK and `production` for store builds.

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
