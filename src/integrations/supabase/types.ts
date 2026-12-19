export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      ai_takes: {
        Row: { competition_id: string; content: Json; created_at: string; data_hash: string; id: string; model: string | null }
        Insert: { competition_id: string; content: Json; created_at?: string; data_hash: string; id?: string; model?: string | null }
        Update: { competition_id?: string; content?: Json; created_at?: string; data_hash?: string; id?: string; model?: string | null }
        Relationships: []
      }
      dawg_awards: {
        Row: { competition_id: string; fetched_at: string | null; responses: Json | null; settings: Json; sheet_url: string | null; updated_at: string }
        Insert: { competition_id: string; fetched_at?: string | null; responses?: Json | null; settings?: Json; sheet_url?: string | null; updated_at?: string }
        Update: { competition_id?: string; fetched_at?: string | null; responses?: Json | null; settings?: Json; sheet_url?: string | null; updated_at?: string }
        Relationships: []
      }
      activities: {
        Row: {
          individual_bonuses: boolean
          lineup: Json | null
          competition_id: string
          completed: boolean
          created_at: string
          format: string
          id: string
          name: string
          type: string
          unit: string | null
          winner: string | null
        }
        Insert: {
          individual_bonuses?: boolean
          lineup?: Json | null
          competition_id: string
          completed?: boolean
          created_at?: string
          format?: string
          id?: string
          name: string
          type: string
          unit?: string | null
          winner?: string | null
        }
        Update: {
          individual_bonuses?: boolean
          lineup?: Json | null
          competition_id?: string
          completed?: boolean
          created_at?: string
          format?: string
          id?: string
          name?: string
          type?: string
          unit?: string | null
          winner?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activities_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      competitions: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          status: string
          theme: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          status?: string
          theme?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          status?: string
          theme?: string
        }
        Relationships: []
      }
      matches: {
        Row: {
          player1b_id: string | null
          player2b_id: string | null
          stage: string
          activity_id: string
          created_at: string
          id: string
          player1_id: string
          player2_id: string
          winner_id: string
        }
        Insert: {
          player1b_id?: string | null
          player2b_id?: string | null
          stage?: string
          activity_id: string
          created_at?: string
          id?: string
          player1_id: string
          player2_id: string
          winner_id: string
        }
        Update: {
          player1b_id?: string | null
          player2b_id?: string | null
          stage?: string
          activity_id?: string
          created_at?: string
          id?: string
          player1_id?: string
          player2_id?: string
          winner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "matches_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      participants: {
        Row: {
          avatar: Json | null
          created_at: string
          id: string
          name: string
          team_id: string
        }
        Insert: {
          avatar?: Json | null
          created_at?: string
          id?: string
          name: string
          team_id: string
        }
        Update: {
          /** Only player_save_avatar may change it; a direct update is rejected. */
          avatar?: Json | null
          created_at?: string
          id?: string
          name?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "participants_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      recaps: {
        Row: {
          activity_id: string | null
          caption: string | null
          competition_id: string
          created_at: string
          id: string
          kind: string
          payload: Json
        }
        Insert: {
          activity_id?: string | null
          caption?: string | null
          competition_id: string
          created_at?: string
          id?: string
          kind: string
          payload?: Json
        }
        Update: {
          activity_id?: string | null
          caption?: string | null
          competition_id?: string
          created_at?: string
          id?: string
          kind?: string
          payload?: Json
        }
        Relationships: [
          {
            foreignKeyName: "recaps_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recaps_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      roasts: {
        Row: {
          competition_id: string
          content: Json
          created_at: string
          id: string
          model: string | null
          spice: string
        }
        Insert: {
          competition_id: string
          content: Json
          created_at?: string
          id?: string
          model?: string | null
          spice?: string
        }
        Update: {
          competition_id?: string
          content?: Json
          created_at?: string
          id?: string
          model?: string | null
          spice?: string
        }
        Relationships: [
          {
            foreignKeyName: "roasts_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      scores: {
        Row: {
          activity_id: string
          created_at: string
          id: string
          individual_score: number | null
          participant_id: string | null
          points_earned: number
          score_type: string
          team_id: string | null
          value: number | null
        }
        Insert: {
          activity_id: string
          created_at?: string
          id?: string
          individual_score?: number | null
          participant_id?: string | null
          points_earned?: number
          score_type?: string
          team_id?: string | null
          value?: number | null
        }
        Update: {
          activity_id?: string
          created_at?: string
          id?: string
          individual_score?: number | null
          participant_id?: string | null
          points_earned?: number
          score_type?: string
          team_id?: string | null
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "scores_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      scoring_rules: {
        Row: {
          competition_id: string
          created_at: string | null
          first_place_bonus: number
          id: string
          last_place_penalty: number
          second_place_bonus: number
          team_loss_points: number
          team_win_points: number
          updated_at: string | null
        }
        Insert: {
          competition_id: string
          created_at?: string | null
          first_place_bonus?: number
          id?: string
          last_place_penalty?: number
          second_place_bonus?: number
          team_loss_points?: number
          team_win_points?: number
          updated_at?: string | null
        }
        Update: {
          competition_id?: string
          created_at?: string | null
          first_place_bonus?: number
          id?: string
          last_place_penalty?: number
          second_place_bonus?: number
          team_loss_points?: number
          team_win_points?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scoring_rules_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: true
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          captain: string
          competition_id: string
          created_at: string
          id: string
          name: string
          total_score: number
        }
        Insert: {
          captain: string
          competition_id: string
          created_at?: string
          id?: string
          name: string
          total_score?: number
        }
        Update: {
          captain?: string
          competition_id?: string
          created_at?: string
          id?: string
          name?: string
          total_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "teams_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      trivia_answers: {
        Row: {
          choice: number
          created_at: string
          elapsed_ms: number
          participant_id: string
          question_index: number
          session_id: string
        }
        Insert: {
          choice: number
          created_at?: string
          elapsed_ms: number
          participant_id: string
          question_index: number
          session_id: string
        }
        Update: {
          choice?: number
          created_at?: string
          elapsed_ms?: number
          participant_id?: string
          question_index?: number
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trivia_answers_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trivia_answers_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "trivia_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      trivia_players: {
        Row: {
          device_id: string
          joined_at: string
          participant_id: string
          session_id: string
        }
        Insert: {
          device_id: string
          joined_at?: string
          participant_id: string
          session_id: string
        }
        Update: {
          device_id?: string
          joined_at?: string
          participant_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trivia_players_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trivia_players_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "trivia_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      trivia_sessions: {
        Row: {
          activity_id: string
          answers_closed: boolean
          competition_id: string
          correct: number | null
          created_at: string
          duration_ms: number
          host_state: Json
          id: string
          leaderboard: Json
          question: Json | null
          question_index: number
          question_started_at: string | null
          status: string
          total_questions: number
          updated_at: string
        }
        Insert: {
          activity_id: string
          answers_closed?: boolean
          competition_id: string
          correct?: number | null
          created_at?: string
          duration_ms?: number
          host_state?: Json
          id?: string
          leaderboard?: Json
          question?: Json | null
          question_index?: number
          question_started_at?: string | null
          status?: string
          total_questions?: number
          updated_at?: string
        }
        Update: {
          activity_id?: string
          answers_closed?: boolean
          competition_id?: string
          correct?: number | null
          created_at?: string
          duration_ms?: number
          host_state?: Json
          id?: string
          leaderboard?: Json
          question?: Json | null
          question_index?: number
          question_started_at?: string | null
          status?: string
          total_questions?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trivia_sessions_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trivia_sessions_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_player_logins: {
        Args: { p_competition_id: string }
        Returns: {
          code: string
          last_seen_at: string | null
          name: string
          participant_id: string
          sessions: number
          team_id: string
          team_name: string
        }[]
      }
      admin_reset_player_code: {
        Args: { p_participant_id: string }
        Returns: string | null
      }
      player_claim_trivia: {
        Args: { p_device: string; p_session: string; p_token: string }
        Returns: string
      }
      player_login: {
        Args: { p_competition_code: string; p_device?: string; p_login_code: string }
        Returns: { competition_id: string; participant_id: string; token: string }[]
      }
      player_logout: {
        Args: { p_token: string }
        Returns: undefined
      }
      player_save_avatar: {
        Args: { p_avatar: Json | null; p_token: string }
        Returns: boolean
      }
      player_session: {
        Args: { p_token: string }
        Returns: {
          avatar: Json | null
          competition_code: string
          competition_id: string
          name: string
          participant_id: string
          team_id: string
          team_name: string
        }[]
      }
      trivia_claim_player: {
        Args: {
          p_device: string
          p_force?: boolean
          p_participant: string
          p_session: string
        }
        Returns: string
      }
      trivia_now: { Args: Record<PropertyKey, never>; Returns: string }
      trivia_submit_answer: {
        Args: {
          p_choice: number
          p_device: string
          p_index: number
          p_participant: string
          p_question: string
          p_session: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DefaultSchema = Database[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof (Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        Database[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? (Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      Database[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof Database },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof Database },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof Database }
  ? Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
