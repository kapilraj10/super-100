import { View, Text, Alert } from "react-native";
import React, {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import * as Notifications from "expo-notifications";
import useUser, { setAuthorizationHeader } from "@/hooks/fetch/useUser";
import { registerForPushNotificationsAsync } from "@/utils/registerForPushNotificationsAsync";
import api from "@/configs/api";
import { router } from "expo-router";

interface NotificationContextType {
  expoPushToken: string | null;
  notification: Notifications.Notification | null;
  error: Error | null;
}

const NotificationContext = createContext<NotificationContextType | undefined>(
  undefined
);

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    Alert.alert("useNotification must be used within a notification provider");
  }
  return context;
};

interface NotificationProviderProps {
  children: ReactNode;
}

export const NotificationProvider: React.FC<NotificationProviderProps> = ({
  children,
}) => {
  const [expoPushToken, setExpoPushToken] = useState("");
  const [notification, setNotification] =
    useState<Notifications.Notification | null>(null);
  const [error, setError] = useState(null);
  const notificationListener = useRef<Notifications.Subscription | undefined>(
    undefined
  );
  const responseListener = useRef<Notifications.Subscription | undefined>(
    undefined
  );
  const { user, loader } = useUser();

  useEffect(() => {
    let isMounted = true;

    if (isMounted) {
      const registerPushNotification = async () => {
        try {
          const token = await registerForPushNotificationsAsync();
          if (token) {
            if (!loader && user && user.pushToken !== token) {
              await setAuthorizationHeader();
              await api.put("/update-push-token", { pushToken: token });
              setExpoPushToken(token);
            }
          }
        } catch (error: any) {
          setError(error);
        }
      };
      registerPushNotification();
    }

    notificationListener.current =
      Notifications.addNotificationReceivedListener((notification) => {
        setNotification(notification);
      });

    responseListener.current =
      Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data as
          | Record<string, unknown>
          | undefined;
        if (data?.courseData) {
          router.push({
            pathname: "/(routes)/course-access",
            params: {
              ...data.courseData,
              activeVideo: data.activeVideo as string | number,
            },
          });
        }
        if (typeof data?.link === "string") {
          router.push(data.link as any);
        }
      });

    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!response?.notification) {
        return;
      }
    });

    return () => {
      isMounted = false;
      notificationListener.current &&
        notificationListener.current.remove();
      responseListener.current &&
        responseListener.current.remove();
    };
  }, [loader]);

  return (
    <NotificationContext.Provider
      value={{ expoPushToken, notification, error }}
    >
      {children}
    </NotificationContext.Provider>
  );
};
