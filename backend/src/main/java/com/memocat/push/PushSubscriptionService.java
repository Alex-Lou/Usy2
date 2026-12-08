package com.memocat.push;

import com.memocat.domain.AppDevice;
import com.memocat.domain.PushSubscription;
import com.memocat.domain.User;
import com.memocat.push.dto.PushSubscribeRequest;
import com.memocat.repository.AppDeviceRepository;
import com.memocat.repository.PushSubscriptionRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ResourceNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class PushSubscriptionService {

    private static final Logger log = LoggerFactory.getLogger(PushSubscriptionService.class);

    static final int MAX_DEVICES_PER_USER = 10;
    private static final int AUTH_SECRET_BYTES = 16;

    private final PushSubscriptionRepository subscriptions;
    private final AppDeviceRepository appDevices;
    private final UserRepository users;

    public PushSubscriptionService(PushSubscriptionRepository subscriptions, AppDeviceRepository appDevices,
                                   UserRepository users) {
        this.subscriptions = subscriptions;
        this.appDevices = appDevices;
        this.users = users;
    }

    /** "Log out all my devices": no device (browser or MemoChat app) gets this account's notifications any more. */
    @Transactional
    public void removeAllOf(String username) {
        users.findByUsername(username).ifPresent(user -> {
            subscriptions.deleteAll(subscriptions.findByUserIdOrderByCreatedAtAsc(user.getId()));
            appDevices.deleteAll(appDevices.findByUserIdOrderByCreatedAtAsc(user.getId()));
        });
    }

    /**
     * Registers one of the apps on this phone ({@code app}: MemoChat or MemoCat, with its Firebase
     * token) for the user, the same way as a browser: idempotent per token, re-bound when another
     * account logs in on it, at most {@value #MAX_DEVICES_PER_USER} apps per user (oldest dropped).
     */
    @Transactional
    public void registerApp(String username, String fcmToken, String app) {
        registerApp(username, fcmToken, app, false);
    }

    /** Told at each start of the app: what changed since (account, app, calls) is saved. */
    @Transactional
    public void registerApp(String username, String fcmToken, String app, boolean nativeCalls) {
        registerApp(username, fcmToken, app, nativeCalls, false);
    }

    /** The same, and whether this version shows messages itself (MemoChat, for WuOS's bands). */
    @Transactional
    public void registerApp(String username, String fcmToken, String app, boolean nativeCalls, boolean nativeMessages) {
        User user = users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
        appDevices.findByFcmToken(fcmToken).ifPresentOrElse(
                existing -> {
                    existing.rebind(user);
                    if (!app.equals(existing.getApp())) {
                        log.info("app device {} of {} is {} (was {})", existing.getId(), username, app, existing.getApp());
                        existing.setApp(app);
                    }
                    existing.setNativeCalls(nativeCalls);
                    existing.setNativeMessages(nativeMessages);
                },
                () -> {
                    AppDevice device = new AppDevice(user, fcmToken, app);
                    device.setNativeCalls(nativeCalls);
                    device.setNativeMessages(nativeMessages);
                    appDevices.save(device);
                });

        List<AppDevice> apps = appDevices.findByUserIdOrderByCreatedAtAsc(user.getId());
        if (apps.size() > MAX_DEVICES_PER_USER) {
            appDevices.deleteAll(apps.subList(0, apps.size() - MAX_DEVICES_PER_USER));
        }
    }

    /**
     * Registers this device for the user (idempotent per endpoint; a device that
     * changes account is re-bound). Keeps at most {@value #MAX_DEVICES_PER_USER}
     * devices per user, dropping the oldest.
     */
    @Transactional
    public void subscribe(String username, PushSubscribeRequest request) {
        String endpoint = request.endpoint();
        if (!PushEndpointPolicy.isAllowed(endpoint)) {
            throw new ContentValidationException(PushError.SERVICE_UNKNOWN);
        }
        String p256dh = canonicalPublicKey(request.keys().p256dh());
        String auth = canonicalAuthSecret(request.keys().auth());
        User user = users.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));

        subscriptions.findByEndpoint(endpoint).ifPresentOrElse(
                existing -> existing.rebind(user, p256dh, auth),
                () -> subscriptions.save(new PushSubscription(user, endpoint, p256dh, auth)));

        List<PushSubscription> devices = subscriptions.findByUserIdOrderByCreatedAtAsc(user.getId());
        if (devices.size() > MAX_DEVICES_PER_USER) {
            subscriptions.deleteAll(devices.subList(0, devices.size() - MAX_DEVICES_PER_USER));
        }
    }

    /**
     * Ties a registration (an app's Firebase token, or a browser's endpoint) to the trusted device
     * that made it: removing that device removes it (see auth/Devices). Nothing when unknown.
     */
    @Transactional
    public void linkToDevice(String fcmToken, String endpoint, Long trustedDeviceId) {
        if (trustedDeviceId == null) {
            return;
        }
        if (fcmToken != null) {
            appDevices.findByFcmToken(fcmToken).ifPresent(d -> d.setTrustedDeviceId(trustedDeviceId));
        }
        if (endpoint != null) {
            subscriptions.findByEndpoint(endpoint).ifPresent(s -> s.setTrustedDeviceId(trustedDeviceId));
        }
    }

    private static String canonicalPublicKey(String value) {
        try {
            byte[] point = WebPushCrypto.fromB64url(value);
            WebPushCrypto.decodePoint(point);
            return WebPushCrypto.b64url(point);
        } catch (IllegalArgumentException e) {
            throw new ContentValidationException(PushError.KEY_INVALID);
        }
    }

    private static String canonicalAuthSecret(String value) {
        try {
            byte[] secret = WebPushCrypto.fromB64url(value);
            if (secret.length != AUTH_SECRET_BYTES) {
                throw new IllegalArgumentException();
            }
            return WebPushCrypto.b64url(secret);
        } catch (IllegalArgumentException e) {
            throw new ContentValidationException(PushError.KEY_INVALID);
        }
    }
}
