import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';

import { t } from '../../../i18n';
import { useAlert } from 'dashboard/composables/useAlert';
import WootInput from 'dashboard/components/widgets/forms/Input';
import NextButton from 'dashboard/components-next/button/Button';
import UsernameField from 'shared/people/UsernameField';
import { useUsernameAvailability } from 'shared/people/useUsernameAvailability';

// Port từ dashboard/routes/dashboard/settings/profile/UserBasicDetails.vue
// (vuelidate → validate tay cùng rule: name required, email required + format).
const INPUT_STYLES: CSSProperties = {
    borderRadius: '0.75rem',
    padding: '0.375rem 0.75rem',
    fontSize: '0.875rem',
    marginBottom: '0.125rem',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface UserBasicDetailsPayload {
    name: string;
    displayName: string;
    username: string;
    email: string;
}

interface UserBasicDetailsProps {
    name: string;
    displayName: string;
    username: string;
    email: string;
    emailEnabled?: boolean;
    onUpdateUser: (payload: UserBasicDetailsPayload) => void;
}

export default function UserBasicDetails({
    name,
    displayName,
    username,
    email,
    emailEnabled = false,
    onUpdateUser,
}: UserBasicDetailsProps) {
    const [userName, setUserName] = useState(name);
    const [userDisplayName, setUserDisplayName] = useState(displayName);
    const [userUsername, setUserUsername] = useState(username);
    const [userEmail, setUserEmail] = useState(email);
    const [nameTouched, setNameTouched] = useState(false);
    const [emailTouched, setEmailTouched] = useState(false);

    useEffect(() => setUserName(name), [name]);
    useEffect(() => setUserDisplayName(displayName), [displayName]);
    useEffect(() => setUserUsername(username), [username]);
    useEffect(() => setUserEmail(email), [email]);

    const usernameAvailability = useUsernameAvailability(userUsername, username).status;
    const usernameInvalid = usernameAvailability !== 'available' && usernameAvailability !== 'unchanged';

    const nameInvalid = userName.trim().length < 1;
    const emailInvalid = !userEmail || !EMAIL_PATTERN.test(userEmail);

    const updateUser = () => {
        setNameTouched(true);
        setEmailTouched(true);
        if (nameInvalid || usernameInvalid || (emailEnabled && emailInvalid)) {
            useAlert(t('PROFILE_SETTINGS.FORM.ERROR'));
            return;
        }
        onUpdateUser({ name: userName, displayName: userDisplayName, username: userUsername, email: userEmail });
    };

    return (
        <form
            className="flex flex-col gap-4"
            onSubmit={event => {
                event.preventDefault();
                updateUser();
            }}
        >
            <WootInput
                value={userName}
                styles={INPUT_STYLES}
                className={nameTouched && nameInvalid ? 'error' : ''}
                label={t('PROFILE_SETTINGS.FORM.NAME.LABEL')}
                placeholder={t('PROFILE_SETTINGS.FORM.NAME.PLACEHOLDER')}
                error={nameTouched && nameInvalid ? t('PROFILE_SETTINGS.FORM.NAME.ERROR') : ''}
                onChange={value => {
                    setUserName(value);
                    setNameTouched(true);
                }}
                onBlur={() => setNameTouched(true)}
            />
            <WootInput
                value={userDisplayName}
                styles={INPUT_STYLES}
                label={t('PROFILE_SETTINGS.FORM.DISPLAY_NAME.LABEL')}
                placeholder={t('PROFILE_SETTINGS.FORM.DISPLAY_NAME.PLACEHOLDER')}
                onChange={setUserDisplayName}
            />
            <UsernameField value={userUsername} onChange={setUserUsername} availability={usernameAvailability} />
            {emailEnabled ? (
                <WootInput
                    value={userEmail}
                    styles={INPUT_STYLES}
                    className={emailTouched && emailInvalid ? 'error' : ''}
                    label={t('PROFILE_SETTINGS.FORM.EMAIL.LABEL')}
                    placeholder={t('PROFILE_SETTINGS.FORM.EMAIL.PLACEHOLDER')}
                    error={emailTouched && emailInvalid ? t('PROFILE_SETTINGS.FORM.EMAIL.ERROR') : ''}
                    onChange={value => {
                        setUserEmail(value);
                        setEmailTouched(true);
                    }}
                    onBlur={() => setEmailTouched(true)}
                />
            ) : null}
            <div>
                <NextButton type="submit" label={t('PROFILE_SETTINGS.BTN_TEXT')} />
            </div>
        </form>
    );
}
